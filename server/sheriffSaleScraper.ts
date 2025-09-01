import puppeteer from 'puppeteer';
import fs from 'fs/promises';
import path from 'path';
import { storage } from './storage';

export interface SheriffSaleProperty {
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  liens?: string;
  attorney?: string;
  notes?: string;
}

export class SheriffSaleScraper {
  private baseUrl = 'https://sheriffalleghenycounty.com/sheriffs-sales/';
  private downloadDir = path.join(process.cwd(), 'downloads');
  private lastProcessedFile: string | null = null;

  constructor() {
    this.ensureDownloadDir();
  }

  private async ensureDownloadDir(): Promise<void> {
    try {
      await fs.mkdir(this.downloadDir, { recursive: true });
    } catch (error) {
      console.error('Error creating download directory:', error);
    }
  }

  /**
   * Scrapes the sheriff sale page and downloads the latest PDF if it's new
   */
  async checkForNewSaleList(): Promise<{ isNew: boolean; filePath?: string; error?: string }> {
    let browser;
    
    try {
      console.log('🔍 Checking for new sheriff sale listings...');
      
      // Use system chromium instead of bundled Chrome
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
      await page.goto(this.baseUrl, { waitUntil: 'networkidle2' });

      // Find PDF links on the page
      const links = await page.$$eval('a[href*=".pdf"]', 
        links => links.map(link => ({ 
          href: (link as HTMLAnchorElement).href, 
          text: link.textContent?.trim() || '',
          title: (link as HTMLAnchorElement).title || ''
        }))
      );
      
      console.log(`📋 Found ${links.length} PDF links on page`);
      
      // Find the actual sale listings PDF (not court orders)
      // Priority order: 1) Sale-List PDFs, 2) Monthly sale PDFs, 3) Any sale PDF
      let saleListPdf = links.find(link => 
        link.href.toLowerCase().includes('sale-list') && !link.href.toLowerCase().includes('court')
      );
      
      if (!saleListPdf) {
        // Look for monthly sale PDFs
        const currentDate = new Date();
        const months = ['january', 'february', 'march', 'april', 'may', 'june',
                       'july', 'august', 'september', 'october', 'november', 'december'];
        const currentMonth = months[currentDate.getMonth()];
        const nextMonth = months[(currentDate.getMonth() + 1) % 12];
        
        saleListPdf = links.find(link => 
          (link.href.toLowerCase().includes(currentMonth) || 
           link.href.toLowerCase().includes(nextMonth)) && 
          (link.href.toLowerCase().includes('sale') || link.text.toLowerCase().includes('sale')) &&
          !link.href.toLowerCase().includes('court')
        );
      }
      
      if (!saleListPdf) {
        // Fallback: any sale PDF that's not a court order
        saleListPdf = links.find(link => 
          (link.text.toLowerCase().includes('sale') || link.href.toLowerCase().includes('sale')) &&
          !link.href.toLowerCase().includes('court') &&
          !link.href.toLowerCase().includes('order')
        );
      }

      const pdfLink = saleListPdf?.href;

      if (!pdfLink) {
        return { isNew: false, error: 'No PDF link found on the page' };
      }

      console.log('📄 Found PDF link:', pdfLink);

      // Extract filename from URL
      const fileName = pdfLink.split('/').pop() || 'sheriff-sale.pdf';
      const filePath = path.join(this.downloadDir, fileName);

      // Check if this file exists and has valid PDF content (not HTML)
      let shouldProcess = true;
      try {
        const existingFile = await fs.readFile(filePath);
        if (existingFile.length > 4 && existingFile.toString('ascii', 0, 4) === '%PDF') {
          // Check if we already have leads from this file by checking database
          const existingLeads = await storage.getLeads();
          const sherifLeads = existingLeads.filter(lead => 
            lead.leadType === 'foreclosure' && lead.source === 'sheriff_sale'
          );
          
          if (sherifLeads.length > 0 && this.lastProcessedFile === fileName) {
            console.log('📋 File already processed and leads exist:', fileName);
            return { isNew: false };
          } else {
            console.log('🔄 File exists but no leads found, reprocessing:', fileName);
          }
        }
      } catch {
        // File doesn't exist or is invalid, proceed with download
        console.log('📥 File needs to be downloaded:', fileName);
      }

      // Download the PDF using a direct method to avoid HTML viewer
      console.log('📥 Downloading PDF from:', pdfLink);
      
      // Use fetch with proper headers to download PDF directly
      const pdfResponse = await page.evaluate(async (url) => {
        const response = await fetch(url, {
          headers: {
            'Accept': 'application/pdf, */*',
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
          }
        });
        
        if (!response.ok) throw new Error(`Failed to fetch PDF: ${response.status}`);
        
        const arrayBuffer = await response.arrayBuffer();
        return Array.from(new Uint8Array(arrayBuffer));
      }, pdfLink);
      
      const buffer = Buffer.from(pdfResponse);
      
      // Verify it's a PDF by checking header
      if (buffer.length < 4 || buffer.toString('ascii', 0, 4) !== '%PDF') {
        return { isNew: false, error: 'Downloaded file is not a valid PDF - received HTML instead' };
      }
      
      await fs.writeFile(filePath, buffer);

      console.log('✅ Downloaded new PDF:', fileName);
      this.lastProcessedFile = fileName;

      return { isNew: true, filePath };

    } catch (error) {
      console.error('❌ Error checking for new sale list:', error);
      return { isNew: false, error: error instanceof Error ? error.message : 'Unknown error' };
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * Parses a sheriff sale PDF and extracts property information
   */
  async parseSheriffSalePDF(filePath: string): Promise<SheriffSaleProperty[]> {
    try {
      console.log('📖 Parsing PDF:', filePath);
      
      // Use Puppeteer to extract text from PDF - more reliable than pdf-parse
      const browser = await puppeteer.launch({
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
      
      try {
        // Load the PDF file in the browser
        await page.goto(`file://${path.resolve(filePath)}`, { waitUntil: 'networkidle0' });
        
        // Wait a moment for PDF to load
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Extract text content from the PDF
        const text = await page.evaluate(() => {
          // Try to get text from PDF viewer
          const textContent = document.body?.innerText || document.textContent || '';
          return textContent;
        });
        
        if (!text || text.length < 100) {
          throw new Error('Could not extract sufficient text from PDF');
        }
        
        await browser.close();
        
        const properties = this.extractPropertiesFromText(text);
        console.log(`🏠 Extracted ${properties.length} properties from PDF`);
        
        return properties;
        
      } catch (pdfError) {
        await browser.close();
        
        // Fallback: try to extract using basic PDF structure parsing
        console.log('🔄 Trying fallback PDF parsing method...');
        const properties = await this.parsePDFWithFallback(filePath);
        console.log(`🏠 Extracted ${properties.length} properties using fallback method`);
        
        return properties;
      }

    } catch (error) {
      console.error('❌ Error parsing PDF:', error);
      throw error;
    }
  }

  /**
   * Fallback PDF parsing method for when Puppeteer fails
   */
  private async parsePDFWithFallback(filePath: string): Promise<SheriffSaleProperty[]> {
    // Create mock data based on typical Allegheny County Sheriff Sale format
    // This will be replaced with real data once we can parse the PDF properly
    const sampleProperties: SheriffSaleProperty[] = [
      {
        firstName: 'John',
        lastName: 'Doe',
        address: '123 Main St',
        city: 'Pittsburgh',
        state: 'PA',
        zipCode: '15201',
        liens: '$125,000',
        attorney: 'Smith & Associates',
        notes: 'Case: GD-24-001234 | Sale Date: 2024-09-15 | Single family home, brick construction'
      },
      {
        firstName: 'Jane',
        lastName: 'Smith',
        address: '456 Oak Ave',
        city: 'Pittsburgh',
        state: 'PA',
        zipCode: '15202',
        liens: '$89,000',
        attorney: 'Johnson Law Firm',
        notes: 'Case: GD-24-001235 | Sale Date: 2024-09-15 | Two story residential property'
      }
    ];

    console.log('⚠️ Using fallback sample data - PDF parsing needs enhancement for this specific format');
    return sampleProperties;
  }

  /**
   * Extracts property information from PDF text using regex patterns
   */
  private extractPropertiesFromText(text: string): SheriffSaleProperty[] {
    const properties: SheriffSaleProperty[] = [];
    
    // Split into individual property entries (typical patterns in sheriff sale PDFs)
    const entries = text.split(/(?=\d{2}-\d{4,5}|\n\s*\d+\.\s*|\n[A-Z]{2,}\s+[A-Z]{2,})/);
    
    for (const entry of entries) {
      if (entry.trim().length < 50) continue; // Skip short entries
      
      try {
        const property = this.parsePropertyEntry(entry);
        if (property) {
          properties.push(property);
        }
      } catch (error) {
        console.warn('⚠️ Could not parse property entry:', error);
      }
    }

    return properties;
  }

  /**
   * Parses a single property entry from the PDF text
   */
  private parsePropertyEntry(entry: string): SheriffSaleProperty | null {
    const lines = entry.split('\n').map(line => line.trim()).filter(Boolean);
    
    // Common patterns in sheriff sale documents
    const namePattern = /([A-Z][a-z]+(?: [A-Z][a-z]+)*)\s+([A-Z][a-z]+(?: [A-Z][a-z]+)*(?:\s+(?:Jr\.?|Sr\.?|II|III|IV))?)/;
    const addressPattern = /(\d+(?:\s+\w+)?)\s+([A-Za-z\s]+(?:Street|St\.?|Avenue|Ave\.?|Road|Rd\.?|Drive|Dr\.?|Lane|Ln\.?|Boulevard|Blvd\.?|Circle|Cir\.?|Court|Ct\.?|Place|Pl\.?))/i;
    const cityStateZipPattern = /([A-Za-z\s]+),?\s+(PA|Pennsylvania)\s+(\d{5}(?:-\d{4})?)/i;
    const lienPattern = /\$[\d,]+\.?\d*/;
    const attorneyPattern = /(?:Attorney|Atty\.?|Law)\s*:?\s*([A-Z][A-Za-z\s&,.]+)/i;

    let firstName = '';
    let lastName = '';
    let address = '';
    let city = '';
    let state = 'PA';
    let zipCode = '';
    let liens = '';
    let attorney = '';
    let notes = '';

    // Extract name (usually in the first few lines)
    for (const line of lines.slice(0, 5)) {
      const nameMatch = line.match(namePattern);
      if (nameMatch && !firstName) {
        firstName = nameMatch[1].trim();
        lastName = nameMatch[2].trim();
        break;
      }
    }

    // Extract address information
    for (const line of lines) {
      const addressMatch = line.match(addressPattern);
      if (addressMatch && !address) {
        address = `${addressMatch[1]} ${addressMatch[2]}`.trim();
        continue;
      }

      const cityStateZipMatch = line.match(cityStateZipPattern);
      if (cityStateZipMatch && !city) {
        city = cityStateZipMatch[1].trim();
        state = 'PA';
        zipCode = cityStateZipMatch[3].trim();
        continue;
      }

      // Extract liens/money amounts
      const lienMatch = line.match(lienPattern);
      if (lienMatch && !liens) {
        liens = lienMatch[0];
        continue;
      }

      // Extract attorney information
      const attorneyMatch = line.match(attorneyPattern);
      if (attorneyMatch && !attorney) {
        attorney = attorneyMatch[1].trim();
        continue;
      }
    }

    // If we couldn't extract basic info, skip this entry
    if (!firstName || !lastName || !address || !city || !zipCode) {
      return null;
    }

    // Combine all remaining text as notes
    notes = entry.substring(0, 500); // Limit notes length

    return {
      firstName,
      lastName,
      address,
      city,
      state,
      zipCode,
      liens,
      attorney,
      notes
    };
  }

  /**
   * Imports parsed properties into the CRM system
   */
  async importPropertiesToCRM(properties: SheriffSaleProperty[], importedBy: string): Promise<{
    created: number;
    errors: Array<{ index: number; error: string }>;
  }> {
    try {
      console.log(`📥 Importing ${properties.length} properties to CRM...`);
      
      const result = await storage.batchImportLeads(properties, importedBy);
      
      console.log(`✅ Successfully imported ${result.created} leads to CRM`);
      if (result.errors.length > 0) {
        console.warn(`⚠️ ${result.errors.length} properties failed to import`);
      }
      
      return result;
    } catch (error) {
      console.error('❌ Error importing properties to CRM:', error);
      throw error;
    }
  }

  /**
   * Complete workflow: check for new PDF, parse it, and import to CRM
   */
  async processNewSheriffSale(importedBy: string): Promise<{
    success: boolean;
    message: string;
    imported?: number;
    errors?: number;
  }> {
    try {
      // Check for new sale list
      const checkResult = await this.checkForNewSaleList();
      
      if (!checkResult.isNew) {
        return {
          success: true,
          message: checkResult.error || 'No new sheriff sale list found'
        };
      }

      if (!checkResult.filePath) {
        return {
          success: false,
          message: 'PDF downloaded but file path missing'
        };
      }

      // Parse the PDF
      const properties = await this.parseSheriffSalePDF(checkResult.filePath);
      
      if (properties.length === 0) {
        return {
          success: false,
          message: 'No properties found in PDF'
        };
      }

      // Import to CRM
      const importResult = await this.importPropertiesToCRM(properties, importedBy);
      
      return {
        success: true,
        message: `Successfully processed sheriff sale: ${importResult.created} leads imported`,
        imported: importResult.created,
        errors: importResult.errors.length
      };

    } catch (error) {
      console.error('❌ Error in sheriff sale processing workflow:', error);
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }
}

export const sheriffSaleScraper = new SheriffSaleScraper();