
import requests
from bs4 import BeautifulSoup
from datetime import datetime, timedelta
import re
import time
from io import BytesIO
from pdfminer.high_level import extract_text
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, WebDriverException
from crm_placeholder import add_record_to_crm

# Login credentials
USERNAME = "propertyspotter"
PASSWORD = "Gameover1!"

def get_date_range():
    end_date = datetime.now()
    start_date = end_date - timedelta(days=5)
    return start_date.strftime("%m/%d/%Y"), end_date.strftime("%m/%d/%Y")

def extract_pdf_data(pdf_content):
    text = extract_text(BytesIO(pdf_content))
    
    data = {
        "principal_address": "",
        "petitioner_name": "",
        "petitioner_mailing_address": "",
        "petitioner_phone": "",
        "attorney_name": "",
        "attorney_phone": ""
    }

    # Extract Principal Address (for deceased)
    principal_address_match = re.search(r"principal residence at\s*(.*?)\n", text, re.IGNORECASE)
    if principal_address_match:
        data["principal_address"] = principal_address_match.group(1).strip()

    # Extract Petitioner Name, Mailing Address, and Phone Number
    # This part needs careful regex as the format might vary.
    # For now, let\"s assume Petitioner Name is the same as Main Party from case details.
    # We will need to refine this based on actual PDF content.
    petitioner_match = re.search(r"Petitioner\(s\) named below, who is/are 18 years of age or older.*?Name:\s*(.*?)\n.*?Address:\s*(.*?)\n.*?Phone:\s*(.*?)\n", text, re.DOTALL)
    if petitioner_match:
        data["petitioner_name"] = petitioner_match.group(1).strip()
        data["petitioner_mailing_address"] = petitioner_match.group(2).strip()
        data["petitioner_phone"] = petitioner_match.group(3).strip()

    # Extract Attorney Name and Phone Number
    attorney_match = re.search(r"Attorney:\s*(.*?)\n.*?Phone:\s*(.*?)\n", text, re.DOTALL)
    if attorney_match:
        data["attorney_name"] = attorney_match.group(1).strip()
        data["attorney_phone"] = attorney_match.group(2).strip()

    return data

def scrape_probate_data():
    base_url = "https://dcr.alleghenycounty.us/Wills/"
    login_url = base_url + "Login.aspx"
    date_search_url = base_url + "PUBLICSEARCH/DateSearch.aspx"

    # Configure Selenium WebDriver
    options = webdriver.ChromeOptions()
    options.add_argument("--headless")  # Run in headless mode (without a UI)
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--window-size=1920,1080")
    
    # Specify the path to chromedriver
    service = Service(executable_path="/usr/local/bin/chromedriver")
    driver = webdriver.Chrome(service=service, options=options)

    try:
        print("Attempting to log in...")
        # Login
        driver.get(login_url)
        WebDriverWait(driver, 30).until(EC.presence_of_element_located((By.ID, "ctl00_ContentPlaceHolder1_txtUserID")))
        driver.find_element(By.ID, "ctl00_ContentPlaceHolder1_txtUserID").send_keys(USERNAME)
        driver.find_element(By.ID, "ctl00_ContentPlaceHolder1_txtPassword").send_keys(PASSWORD)
        driver.find_element(By.ID, "ctl00_ContentPlaceHolder1_btnLogin").click()

        # Wait for an element that appears after successful login on the home page
        # This is more robust than just checking the URL, as redirects can be tricky.
        # The 'Case Search by Date Range' link is a good indicator of successful login.
        WebDriverWait(driver, 30).until(EC.presence_of_element_located((By.LINK_TEXT, "Case Search by Date Range")))
        print("Successfully logged in and reached home page.")

        # Navigate to date search page
        print("Navigating to date search page...")
        driver.get(date_search_url)
        WebDriverWait(driver, 30).until(EC.presence_of_element_located((By.ID, "ctl00_ContentPlaceHolder1_txtBeginFilingDate")))
        print("Navigated to date search page.")

        start_date, end_date = get_date_range()
        driver.find_element(By.ID, "ctl00_ContentPlaceHolder1_txtBeginFilingDate").send_keys(start_date)
        driver.find_element(By.ID, "ctl00_ContentPlaceHolder1_txtEndFilingDate").send_keys(end_date)
        
        # Select 'LETTERS OF ADMINISTRATION'
        case_type_dropdown = driver.find_element(By.ID, "ctl00_ContentPlaceHolder1_ddlCaseType")
        for option in case_type_dropdown.find_elements(By.TAG_NAME, "option"):
            if "LETTERS OF ADMINISTRATION" in option.text:
                option.click()
                break
        
        driver.find_element(By.ID, "ctl00_ContentPlaceHolder1_btnSearch").click()
        print("Performed search.")

        # Wait for search results to load
        WebDriverWait(driver, 30).until(EC.presence_of_element_located((By.ID, "ctl00_ContentPlaceHolder1_gvResults")))
        search_results_html = driver.page_source
        soup = BeautifulSoup(search_results_html, "html.parser")
        case_links = soup.find_all("a", href=re.compile(r"CaseDetail\\.aspx\\?CaseID="))
        print(f"Found {len(case_links)} case links.")

        for link in case_links:
            case_id = link["href"].split("=")[-1]
            case_detail_url = base_url + "PUBLICSEARCH/CaseDetail.aspx?CaseID=" + case_id
            print(f"Processing case: {case_id} at {case_detail_url}")

            driver.get(case_detail_url)
            WebDriverWait(driver, 30).until(EC.presence_of_element_located((By.ID, "ctl00_ContentPlaceHolder1_lblCaseID")))
            detail_soup = BeautifulSoup(driver.page_source, "html.parser")

            # Extract Main Party information
            main_party_row = detail_soup.find("th", string="Main Party").find_next("table").find_all("tr")[-1]
            main_party_data = [td.get_text(strip=True) for td in main_party_row.find_all("td")]
            
            main_party_lname = main_party_data[1]
            main_party_fname = main_party_data[2]
            main_party_address = main_party_data[4]
            main_party_phone = main_party_data[5]

            # Extract Attorney information
            attorney_row = detail_soup.find("th", string="Other Party").find_next("table").find_all("tr")[-1]
            attorney_data = [td.get_text(strip=True) for td in attorney_row.find_all("td")]
            attorney_name = f"{attorney_data[2]} {attorney_data[1]}"
            attorney_phone = attorney_data[5]

            # Find the PDF link for 'LETTERS OF ADMINISTRATION'
            pdf_link_element = driver.find_element(By.XPATH, "//td[contains(text(), 'LETTERS OF ADMINISTRATION')]/following-sibling::td/a[text()='Image']")
            if pdf_link_element:
                pdf_url = pdf_link_element.get_attribute("href")
                print(f"Downloading PDF from: {pdf_url}")
                pdf_response = requests.get(pdf_url)
                if pdf_response.status_code == 200:
                    pdf_data = extract_pdf_data(pdf_response.content)
                    
                    # Extract deceased name from case header for CRM notes
                    deceased_name = ""
                    case_header_element = detail_soup.find("th", string="Case Header:")
                    if case_header_element:
                        deceased_name = case_header_element.find_next_sibling("td").get_text(strip=True)

                    # Prepare data for CRM
                    crm_record = {
                        "first_name": main_party_fname,
                        "last_name": main_party_lname,
                        "property_address": pdf_data.get("principal_address", ""),
                        "property_city": "", # To be extracted from principal_address
                        "property_state": "", # To be extracted from principal_address
                        "property_zip": "", # To be extracted from principal_address
                        "mailing_address": main_party_address,
                        "mailing_city": "", # To be extracted from main_party_address
                        "mailing_state": "", # To be extracted from main_party_address
                        "mailing_zip": "", # To be extracted from main_party_address
                        "phone_number": main_party_phone,
                        "attorney_name": attorney_name,
                        "attorney_phone": attorney_phone,
                        "notes": f"Probate lead - Deceased: {deceased_name}"
                    }
                    add_record_to_crm(crm_record)
                else:
                    print(f"Failed to download PDF: {pdf_response.status_code}")
            else:
                print("PDF link not found for LETTERS OF ADMINISTRATION.")

    except TimeoutException:
        print("Timeout occurred. Element not found within the specified time.")
        driver.save_screenshot("timeout_screenshot.png")
        print("Screenshot saved as timeout_screenshot.png")
    except WebDriverException as e:
        print(f"WebDriver error occurred: {e}")
        driver.save_screenshot("webdriver_error.png")
        print("Screenshot saved as webdriver_error.png")
    except Exception as e:
        print(f"An unexpected error occurred: {e}")
    finally:
        driver.quit()

if __name__ == "__main__":
    scrape_probate_data()


