import puppeteer from 'puppeteer';
import fs from 'fs/promises';
import path from 'path';
import { storage } from './storage';
// PDF parsing temporarily disabled due to compatibility issues

export interface ProbateProperty {
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  phone?: string;
  email?: string;
  attorney?: string;
  attorneyPhone?: string;
  notes?: string;
  deceasedName?: string;
}

export class ProbateScraper {
  private baseUrl = 'https://dcr.alleghenycounty.us/Wills/';
  private downloadDir = path.join(process.cwd(), 'probate_downloads');
  private lastProcessedDate: string | null = null;
  private username = process.env.PROBATE_USERNAME || '';
  private password = process.env.PROBATE_PASSWORD || '';

  constructor() {
    this.ensureDownloadDir();
  }

  private async ensureDownloadDir(): Promise<void> {
    try {
      await fs.mkdir(this.downloadDir, { recursive: true });
    } catch (error) {
      console.error('Error creating probate download directory:', error);
    }
  }

  /**
   * Scrapes the Allegheny County probate database for new Letters of Administration cases
   */
  async checkForNewProbateCases(): Promise<{ isNew: boolean; cases?: ProbateProperty[]; error?: string }> {
    if (!this.username || !this.password) {
      return { isNew: false, error: 'Probate credentials not configured. Please set PROBATE_USERNAME and PROBATE_PASSWORD environment variables.' };
    }
    let browser;
    
    try {
      console.log('🔍 Checking for new probate cases (Letters of Administration)...');
      
      browser = await puppeteer.launch({
        headless: true,
        executablePath: '/nix/store/zi4f80l169xlmivz8vja8wlphq74qqk0-chromium-125.0.6422.141/bin/chromium',
        args: [
          '--no-sandbox', 
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--disable-extensions',
          '--no-first-run',
          '--disable-default-apps',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
          '--disable-renderer-backgrounding'
        ]
      });

      const page = await browser.newPage();
      
      // Login to probate system
      const loginSuccess = await this.loginToProbateSystem(page);
      if (!loginSuccess) {
        return { isNew: false, error: 'Failed to login to probate system' };
      }
      
      // Search for Letters of Administration cases
      const searchResults = await this.searchForLettersOfAdministration(page);
      
      if (searchResults.length === 0) {
        return { isNew: false, error: 'No new Letters of Administration cases found' };
      }

      console.log(`📋 Found ${searchResults.length} probate cases to process`);
      return { isNew: true, cases: searchResults };

    } catch (error) {
      console.error('❌ Error checking for probate cases:', error);
      return { isNew: false, error: error instanceof Error ? error.message : 'Unknown error' };
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * Login to the Allegheny County probate system
   */
  private async loginToProbateSystem(page: any): Promise<boolean> {
    try {
      console.log('🔐 Logging into probate system...');
      
      const loginUrl = this.baseUrl + 'Login.aspx';
      await page.goto(loginUrl, { waitUntil: 'networkidle2' });
      
      // Wait for login form (using actual field IDs from the site)
      await page.waitForSelector('#tbUserId', { timeout: 10000 });
      
      // Fill login credentials
      await page.type('#tbUserId', this.username);
      await page.type('#tbPassword', this.password);
      
      // Click login button
      await page.click('#btnLogin');
      
      // Wait for successful login (look for navigation or main menu)
      await page.waitForSelector('a[href*="DateSearch.aspx"], a[href*="Search"], .menu, #menu', { timeout: 15000 });
      
      console.log('✅ Successfully logged into probate system');
      return true;
      
    } catch (error) {
      console.error('❌ Failed to login to probate system:', error);
      return false;
    }
  }

  /**
   * Searches for Letters of Administration cases in the last 5 days
   */
  private async searchForLettersOfAdministration(page: any): Promise<ProbateProperty[]> {
    const cases: ProbateProperty[] = [];
    
    try {
      // Calculate date range (last 5 days)
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(endDate.getDate() - 5);
      
      const startDateStr = startDate.toLocaleDateString('en-US');
      const endDateStr = endDate.toLocaleDateString('en-US');
      
      console.log(`🗓️ Searching for cases from ${startDateStr} to ${endDateStr}`);
      
      // Navigate to date search page
      const dateSearchUrl = this.baseUrl + 'PUBLICSEARCH/DateSearch.aspx';
      await page.goto(dateSearchUrl, { waitUntil: 'networkidle2' });
      
      // Wait for search form
      await page.waitForSelector('#ctl00_ContentPlaceHolder1_txtBeginFilingDate', { timeout: 10000 });
      
      // Clear and fill date fields
      await page.evaluate(() => {
        (document.getElementById('ctl00_ContentPlaceHolder1_txtBeginFilingDate') as any).value = '';
        (document.getElementById('ctl00_ContentPlaceHolder1_txtEndFilingDate') as any).value = '';
      });
      
      await page.type('#ctl00_ContentPlaceHolder1_txtBeginFilingDate', startDateStr);
      await page.type('#ctl00_ContentPlaceHolder1_txtEndFilingDate', endDateStr);
      
      // Select 'LETTERS OF ADMINISTRATION' from dropdown
      await page.select('#ctl00_ContentPlaceHolder1_ddlCaseType', 'LETTERS OF ADMINISTRATION');
      
      // Submit search
      await page.click('#ctl00_ContentPlaceHolder1_btnSearch');
      
      // Wait for results
      await page.waitForSelector('#ctl00_ContentPlaceHolder1_gvResults', { timeout: 15000 });
      
      // Extract case links
      const caseLinks = await page.$$eval('a[href*="CaseDetail.aspx?CaseID="]', (links: any) => 
        links.map((link: any) => ({
          href: link.href,
          caseId: link.href.split('CaseID=')[1]
        }))
      );
      
      console.log(`🔍 Found ${caseLinks.length} case(s) to process`);
      
      // Process each case
      for (const caseLink of caseLinks.slice(0, 10)) { // Limit to 10 cases for now
        try {
          const caseData = await this.processCaseDetail(page, caseLink.caseId);
          if (caseData) {
            cases.push(caseData);
          }
        } catch (error) {
          console.error(`❌ Error processing case ${caseLink.caseId}:`, error);
        }
        
        // Small delay between cases
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      
      return cases;
      
    } catch (error) {
      console.error('❌ Error searching for Letters of Administration:', error);
      return [];
    }
  }

  /**
   * Process individual case details and extract data
   */
  private async processCaseDetail(page: any, caseId: string): Promise<ProbateProperty | null> {
    try {
      console.log(`📋 Processing case ID: ${caseId}`);
      
      const caseDetailUrl = this.baseUrl + `PUBLICSEARCH/CaseDetail.aspx?CaseID=${caseId}`;
      await page.goto(caseDetailUrl, { waitUntil: 'networkidle2' });
      
      // Wait for case details to load
      await page.waitForSelector('#ctl00_ContentPlaceHolder1_lblCaseID', { timeout: 10000 });
      
      // Extract main party information (petitioner)
      const mainPartyData = await page.evaluate(() => {
        const mainPartyTable = document.querySelector('th:contains("Main Party")')?.parentElement?.parentElement?.querySelector('table');
        if (mainPartyTable) {
          const rows = mainPartyTable.querySelectorAll('tr');
          const lastRow = rows[rows.length - 1];
          const cells = lastRow.querySelectorAll('td');
          return {
            lastName: cells[1]?.textContent?.trim() || '',
            firstName: cells[2]?.textContent?.trim() || '',
            address: cells[4]?.textContent?.trim() || '',
            phone: cells[5]?.textContent?.trim() || ''
          };
        }
        return null;
      });
      
      // Extract attorney information
      const attorneyData = await page.evaluate(() => {
        const otherPartyTable = document.querySelector('th:contains("Other Party")')?.parentElement?.parentElement?.querySelector('table');
        if (otherPartyTable) {
          const rows = otherPartyTable.querySelectorAll('tr');
          const lastRow = rows[rows.length - 1];
          const cells = lastRow.querySelectorAll('td');
          return {
            firstName: cells[2]?.textContent?.trim() || '',
            lastName: cells[1]?.textContent?.trim() || '',
            phone: cells[5]?.textContent?.trim() || ''
          };
        }
        return null;
      });
      
      // Extract deceased name from case header
      const deceasedName = await page.evaluate(() => {
        const caseHeader = document.querySelector('th:contains("Case Header:")')?.parentElement?.querySelector('td');
        return caseHeader?.textContent?.trim() || '';
      });
      
      // Look for PDF with Letters of Administration (simplified extraction for now)
      const pdfData = await this.extractPDFData(page);
      
      if (!mainPartyData) {
        console.warn(`⚠️ Could not extract main party data for case ${caseId}`);
        return null;
      }
      
      // Parse address into components
      const addressParts = this.parseAddress(pdfData.principalAddress || mainPartyData.address);
      
      return {
        firstName: mainPartyData.firstName,
        lastName: mainPartyData.lastName,
        address: addressParts.address,
        city: addressParts.city,
        state: addressParts.state || 'PA',
        zipCode: addressParts.zipCode,
        phone: pdfData.petitionerPhone || mainPartyData.phone,
        attorney: attorneyData ? `${attorneyData.firstName} ${attorneyData.lastName}`.trim() : undefined,
        attorneyPhone: attorneyData?.phone,
        deceasedName: deceasedName,
        notes: `Probate Case: Letters of Administration | Case ID: ${caseId} | Deceased: ${deceasedName} | Filed: ${new Date().toDateString()}`
      };
      
    } catch (error) {
      console.error(`❌ Error processing case detail ${caseId}:`, error);
      return null;
    }
  }

  /**
   * Extract PDF data from the case detail page
   */
  private async extractPDFData(page: any): Promise<{
    principalAddress?: string;
    petitionerName?: string;
    petitionerPhone?: string;
    attorneyName?: string;
    attorneyPhone?: string;
  }> {
    try {
      // Look for PDF link with 'LETTERS OF ADMINISTRATION'
      const pdfLink = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('tr'));
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          if (row.textContent && row.textContent.includes('LETTERS OF ADMINISTRATION')) {
            const imageLink = row.querySelector('a[href*=".pdf"], a[title*="Image"]');
            return imageLink ? imageLink.href : null;
          }
        }
        return null;
      });
      
      if (!pdfLink) {
        console.log('⚠️ No PDF link found for Letters of Administration');
        return {};
      }
      
      console.log('📄 Found PDF link:', pdfLink);
      
      // For now, return empty data since PDF parsing is temporarily disabled
      console.log('📄 PDF parsing temporarily disabled - using web page data only');
      return {};
      
    } catch (error) {
      console.error('❌ Error extracting PDF data:', error);
      return {};
    }
  }

  /**
   * Extract structured data from PDF text content
   */
  private extractDataFromPDFText(text: string): {
    principalAddress?: string;
    petitionerName?: string;
    petitionerPhone?: string;
    attorneyName?: string;
    attorneyPhone?: string;
  } {
    const data: any = {};
    
    try {
      // Extract Principal Address (property of deceased)
      const principalAddressMatch = text.match(/principal\s+residence\s+at\s*([^\n]+)/i);
      if (principalAddressMatch) {
        data.principalAddress = principalAddressMatch[1].trim();
      }
      
      // Extract Petitioner information
      const petitionerMatch = text.match(/Petitioner.*?Name:\s*([^\n]+).*?Address:\s*([^\n]+).*?Phone:\s*([^\n]+)/i);
      if (petitionerMatch) {
        data.petitionerName = petitionerMatch[1].trim();
        data.petitionerPhone = petitionerMatch[3].trim();
      }
      
      // Extract Attorney information
      const attorneyMatch = text.match(/Attorney:\s*([^\n]+).*?Phone:\s*([^\n]+)/i);
      if (attorneyMatch) {
        data.attorneyName = attorneyMatch[1].trim();
        data.attorneyPhone = attorneyMatch[2].trim();
      }
      
    } catch (error) {
      console.error('❌ Error parsing PDF text:', error);
    }
    
    return data;
  }
  
  /**
   * Parse address string into components
   */
  private parseAddress(addressString: string): {
    address: string;
    city: string;
    state: string;
    zipCode: string;
  } {
    const defaultResult = {
      address: addressString,
      city: '',
      state: 'PA',
      zipCode: ''
    };
    
    if (!addressString) return defaultResult;
    
    // Common pattern: "123 Main St, Pittsburgh, PA 15201"
    const match = addressString.match(/^([^,]+),\s*([^,]+),\s*(PA|Pennsylvania)\s*(\d{5}(?:-\d{4})?)?\s*$/i);
    if (match) {
      return {
        address: match[1].trim(),
        city: match[2].trim(),
        state: 'PA',
        zipCode: match[4] || ''
      };
    }
    
    return defaultResult;
  }

  /**
   * Imports probate properties into the CRM system
   */
  async importProbatePropertiesToCRM(properties: ProbateProperty[], importedBy: string): Promise<{
    created: number;
    errors: Array<{ index: number; error: string }>;
  }> {
    try {
      console.log(`📥 Importing ${properties.length} probate leads to CRM...`);
      
      // Transform probate properties to match the leads schema
      const transformedLeads = properties.map(property => ({
        firstName: property.firstName,
        lastName: property.lastName,
        address: property.address,
        city: property.city,
        state: property.state,
        zipCode: property.zipCode,
        ownerPhone: property.phone,
        ownerEmail: property.email,
        attorney: property.attorney,
        notes: property.notes,
        leadType: 'probate' as const,
        source: 'probate_scraper' as const
      }));
      
      const result = await storage.batchImportLeads(transformedLeads, importedBy);
      
      console.log(`✅ Successfully imported ${result.created} probate leads to CRM`);
      if (result.errors.length > 0) {
        console.warn(`⚠️ ${result.errors.length} probate properties failed to import`);
      }
      
      return result;
    } catch (error) {
      console.error('❌ Error importing probate properties to CRM:', error);
      throw error;
    }
  }

  /**
   * Complete workflow: check for new probate cases, process them, and import to CRM
   */
  async processNewProbateCases(importedBy: string): Promise<{
    success: boolean;
    message: string;
    imported?: number;
    errors?: number;
  }> {
    try {
      // Check for new probate cases
      const checkResult = await this.checkForNewProbateCases();
      
      if (!checkResult.isNew || !checkResult.cases) {
        return {
          success: true,
          message: checkResult.error || 'No new probate cases found'
        };
      }

      const properties = checkResult.cases;
      
      if (properties.length === 0) {
        return {
          success: false,
          message: 'No probate properties found to process'
        };
      }

      // Import to CRM
      const importResult = await this.importProbatePropertiesToCRM(properties, importedBy);
      
      return {
        success: true,
        message: `Successfully processed probate cases: ${importResult.created} leads imported`,
        imported: importResult.created,
        errors: importResult.errors.length
      };

    } catch (error) {
      console.error('❌ Error in probate processing workflow:', error);
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }
}

export const probateScraper = new ProbateScraper();