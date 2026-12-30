"use strict";

/*
====================================================

GBS HOSPITAL MANAGEMENT SYSTEM

DATABASE BACKUP SCHEDULER

Production Hardened
CommonJS Only

LOCATION:
src/core/database/backup/backup.scheduler.js

====================================================
*/


const logger =
require("../../utils/logger");

const metricsService =
require("../../monitoring/metrics.service");

const {
executeWithDbRecovery
}
=
require("../prisma.connection");

const {
createDatabaseBackup
}
=
require("./backup.manager");




let scheduler = null;

const schedulerState = {
    runs: 0,
    failures: 0,
    lastRunAt: null,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastError: null
};





function startBackupScheduler(){


    if(scheduler){


        logger.warn({

            message:
            "Backup scheduler already running"

        });


        return false;


    }





    const intervalMinutes =
    Number(

        process.env.BACKUP_INTERVAL_MINUTES || 1440

    );




    const interval =

    Math.max(

        intervalMinutes,

        10

    )

    *

    60

    *

    1000;







    scheduler =

    setInterval(

        async()=>{


            try{


                logger.info({

                    message:
                    "Scheduled database backup started"

                });



                schedulerState.runs += 1;
                schedulerState.lastRunAt = new Date().toISOString();

                await executeWithDbRecovery(
                    () => createDatabaseBackup(),
                    { maxAttempts: 3, baseDelayMs: 250 }
                );

                schedulerState.lastSuccessAt = new Date().toISOString();
                schedulerState.lastError = null;
                metricsService.increment("background.jobs_succeeded", 1);

                logger.info({

                    message:
                    "Scheduled database backup completed"

                });



            }

            catch(error){

                schedulerState.failures += 1;
                schedulerState.lastFailureAt = new Date().toISOString();
                schedulerState.lastError = error.message;
                metricsService.increment("background.jobs_failed", 1);

                logger.error({

                    message:
                    "Scheduled database backup failed",


                    error:
                    error.message


                });


            }



        },

        interval


    );






    logger.info({

        message:
        "Database backup scheduler enabled",


        intervalMinutes

    });



    return true;


}







function stopBackupScheduler(){



    if(!scheduler){


        return false;


    }



    clearInterval(
        scheduler
    );



    scheduler = null;




    logger.info({

        message:
        "Database backup scheduler stopped"

    });



    return true;



}






function getBackupSchedulerStatus(){


    return Object.freeze({


        running:
            Boolean(scheduler),
        runs:
            schedulerState.runs,
        failures:
            schedulerState.failures,
        lastRunAt:
            schedulerState.lastRunAt,
        lastSuccessAt:
            schedulerState.lastSuccessAt,
        lastFailureAt:
            schedulerState.lastFailureAt,
        lastError:
            schedulerState.lastError


    });


}






module.exports = {


    startBackupScheduler,


    stopBackupScheduler,


    getBackupSchedulerStatus


};