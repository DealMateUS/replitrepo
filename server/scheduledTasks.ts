import * as cron from 'node-cron';
import { sheriffSaleScraper } from './sheriffSaleScraper';
import { probateScraper } from './probateScraper';

export class ScheduledTasks {
  private sheriffSaleJob: any | null = null;
  private probateJob: any | null = null;
  private currentMonth: number | null = null;
  private foundThisMonth: boolean = false;

  constructor() {
    this.startSheriffSaleMonitoring();
    this.startProbateMonitoring();
  }

  /**
   * Starts the monthly sheriff sale monitoring
   * Runs daily starting from the 1st of each month until new list is found
   */
  private startSheriffSaleMonitoring(): void {
    console.log('🗓️ Starting sheriff sale monitoring schedule...');

    // Run every day at 9 AM
    this.sheriffSaleJob = cron.schedule('0 9 * * *', async () => {
      const currentDate = new Date();
      const currentMonth = currentDate.getMonth();
      const currentDay = currentDate.getDate();

      // Reset monthly tracking on the 1st
      if (currentDay === 1) {
        this.currentMonth = currentMonth;
        this.foundThisMonth = false;
        console.log(`📅 New month detected: ${currentDate.toLocaleDateString()}. Resetting sheriff sale monitoring.`);
      }

      // Only check if:
      // 1. We're in a new month (from the 1st onwards)
      // 2. We haven't found a new list this month yet
      if (this.currentMonth === currentMonth && !this.foundThisMonth) {
        console.log(`🔍 Checking for sheriff sale updates (Day ${currentDay} of month)...`);
        
        try {
          // Use a system user ID for automated imports
          // In a real system, you might want to configure this
          const systemUserId = 'system-sheriff-scraper';
          
          const result = await sheriffSaleScraper.processNewSheriffSale(systemUserId);
          
          if (result.success && result.imported && result.imported > 0) {
            this.foundThisMonth = true;
            console.log(`✅ ${result.message}`);
            console.log(`🛑 New sheriff sale found! Stopping checks until next month.`);
            
            // Optionally send notification (email, Slack, etc.)
            await this.sendNotification({
              type: 'success',
              message: result.message,
              imported: result.imported,
              errors: result.errors
            });
          } else {
            console.log(`ℹ️ ${result.message}`);
          }
          
        } catch (error) {
          console.error('❌ Error in scheduled sheriff sale check:', error);
          
          await this.sendNotification({
            type: 'error',
            message: error instanceof Error ? error.message : 'Unknown error occurred'
          });
        }
      } else if (this.foundThisMonth) {
        console.log('📋 Sheriff sale already processed this month. Skipping check.');
      } else {
        console.log('📅 Not yet time to start checking (waiting for new month).');
      }
    });

    // Start the cron job
    this.sheriffSaleJob.start();
    console.log('✅ Sheriff sale monitoring scheduled successfully');
  }

  /**
   * Starts the daily probate monitoring
   * Runs daily at 10 AM to check for new Letters of Administration cases
   */
  private startProbateMonitoring(): void {
    console.log('🗓️ Starting probate monitoring schedule...');

    // Run every day at 10 AM (1 hour after sheriff sale check)
    this.probateJob = cron.schedule('0 10 * * *', async () => {
      console.log('🔍 Checking for probate updates (Letters of Administration)...');
      
      try {
        // Use a system user ID for automated imports
        const systemUserId = 'system-probate-scraper';
        
        const result = await probateScraper.processNewProbateCases(systemUserId);
        
        if (result.success && result.imported && result.imported > 0) {
          console.log(`✅ ${result.message}`);
          
          // Send notification about probate import
          await this.sendNotification({
            type: 'success',
            message: result.message,
            imported: result.imported,
            errors: result.errors,
            source: 'probate'
          });
        } else {
          console.log(`ℹ️ Probate check: ${result.message}`);
        }
        
      } catch (error) {
        console.error('❌ Error in scheduled probate check:', error);
        
        await this.sendNotification({
          type: 'error',
          message: error instanceof Error ? error.message : 'Unknown error occurred',
          source: 'probate'
        });
      }
    });

    // Start the probate cron job
    this.probateJob.start();
    console.log('✅ Probate monitoring scheduled successfully');
  }

  /**
   * Manually trigger a probate check (for testing or immediate needs)
   */
  async triggerManualProbateCheck(userId: string): Promise<{
    success: boolean;
    message: string;
    imported?: number;
    errors?: number;
  }> {
    console.log('🔧 Manual probate check triggered');
    
    try {
      return await probateScraper.processNewProbateCases(userId);
    } catch (error) {
      console.error('❌ Error in manual probate check:', error);
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Manually trigger a sheriff sale check (for testing or immediate needs)
   */
  async triggerManualCheck(userId: string): Promise<{
    success: boolean;
    message: string;
    imported?: number;
    errors?: number;
  }> {
    console.log('🔧 Manual sheriff sale check triggered');
    
    try {
      const result = await sheriffSaleScraper.processNewSheriffSale(userId);
      
      if (result.success && result.imported && result.imported > 0) {
        this.foundThisMonth = true; // Prevent duplicate checks
      }
      
      return result;
    } catch (error) {
      console.error('❌ Error in manual sheriff sale check:', error);
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      };
    }
  }

  /**
   * Send notifications about processing results (sheriff sale or probate)
   */
  private async sendNotification(notification: {
    type: 'success' | 'error';
    message: string;
    imported?: number;
    errors?: number;
    source?: 'sheriff' | 'probate';
  }): Promise<void> {
    // This is where you could integrate with email, Slack, SMS, etc.
    // For now, we'll just log to console
    
    const timestamp = new Date().toISOString();
    const sourceLabel = notification.source === 'probate' ? 'PROBATE' : 'SHERIFF SALE';
    
    if (notification.type === 'success') {
      console.log(`🔔 ${sourceLabel} SUCCESS [${timestamp}]: ${notification.message}`);
      if (notification.imported) {
        console.log(`   📊 Imported: ${notification.imported} leads`);
      }
      if (notification.errors) {
        console.log(`   ⚠️ Errors: ${notification.errors} properties failed`);
      }
    } else {
      console.log(`🚨 ${sourceLabel} ERROR [${timestamp}]: ${notification.message}`);
    }
  }

  /**
   * Stop all scheduled tasks
   */
  stop(): void {
    if (this.sheriffSaleJob) {
      this.sheriffSaleJob.destroy();
      console.log('🛑 Sheriff sale monitoring stopped');
    }
    if (this.probateJob) {
      this.probateJob.destroy();
      console.log('🛑 Probate monitoring stopped');
    }
  }

  /**
   * Get current monitoring status
   */
  getStatus(): {
    sheriffSale: {
      isRunning: boolean;
      currentMonth: number | null;
      foundThisMonth: boolean;
      nextCheck: string | null;
    };
    probate: {
      isRunning: boolean;
      nextCheck: string | null;
    };
  } {
    return {
      sheriffSale: {
        isRunning: this.sheriffSaleJob !== null,
        currentMonth: this.currentMonth,
        foundThisMonth: this.foundThisMonth,
        nextCheck: this.sheriffSaleJob ? 'Daily at 9:00 AM' : null
      },
      probate: {
        isRunning: this.probateJob !== null,
        nextCheck: this.probateJob ? 'Daily at 10:00 AM' : null
      }
    };
  }
}

// Create and export the scheduler instance
export const scheduledTasks = new ScheduledTasks();