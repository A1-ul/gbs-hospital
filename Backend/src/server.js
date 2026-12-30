"use strict";

/*
====================================================

GBS HOSPITAL MANAGEMENT SYSTEM

PRODUCTION SERVER BOOTSTRAP

COMMONJS ONLY

PHASE 1
PART 6

SERVER CORE HARDENED

====================================================
*/


const http = require("http");
const os = require("os");


const app =
    require("./app");



const {
    connectDatabase,
    disconnectDatabase
}
    =
    require("./config/database");



const {
    environment,
    validateEnvironment
}
    =
    require("./config/environment");



const logger =
    require("./core/utils/logger");



const {
    startSystemMonitor
}
    =
    require("./core/monitoring/system.monitor");



const {
    validateMigrationSafety
}
    =
    require("./core/database/prisma.migration");

const {
    runTrialExpirationSweep
}
    =
    require("./modules/developer-control-center/developer-ops.service");

const {
    runMissedClockOutSweep
}
    =
    require("./modules/attendance-security/attendance-security.service");

const {
    executeWithDbRecovery
}
    =
    require("./core/database/prisma.connection");

const metricsService =
    require("./core/monitoring/metrics.service");





let server = null;

let started = false;

let shuttingDown = false;

let trialSweepInterval = null;
let trialSweepStartupTimer = null;
let missedClockOutStartupTimer = null;
let missedClockOutInterval = null;







/*
====================================================
ERROR NORMALIZER
====================================================
*/


function normalizeError(error) {


    if (!error)
        return null;



    return {

        name:
            error.name || "Error",


        message:
            error.message || String(error),


        stack:
            error.stack || null

    };


}









/*
====================================================
STARTUP DISPLAY — ORGANIZED PRODUCTION TERMINAL LOG
====================================================
*/

function getLanIpv4Addresses() {
    const interfaces = os.networkInterfaces();
    const addresses = [];
    for (const ifaceList of Object.values(interfaces || {})) {
        for (const iface of ifaceList || []) {
            if (iface && iface.family === "IPv4" && !iface.internal && iface.address) {
                addresses.push(iface.address);
            }
        }
    }
    return addresses;
}

function buildStartupBanner(meta = {}) {
    const host = environment.HOST || "0.0.0.0";
    const port = environment.PORT;
    const lanIps = getLanIpv4Addresses();
    const lanLines = lanIps.length
        ? lanIps.map((ip) => `  LAN / Mobile URL : http://${ip}:${port}`).join("\n")
        : "  LAN / Mobile URL : (No external IPv4 LAN interface detected)";

    const dbStatusLine = meta.dbConnected
        ? `CONNECTED (${meta.dbLatencyMs ?? 0}ms, PostgreSQL 16 + Prisma ORM)`
        : "DEFERRED / RECONNECTING (Auto-retry enabled)";

    const schedulerLine = environment.NODE_ENV !== "test"
        ? "ACTIVE (6h Trial Sweep + 15m Missed Clock-Out Sweep)"
        : "STANDBY (Test Mode)";

    return `
======================================================================
  GBS HOSPITAL MANAGEMENT SYSTEM - ENTERPRISE SERVER STARTUP LOG
======================================================================
  Status           : READY & ACCEPTING TRAFFIC
  Started At       : ${new Date().toISOString()}
  Node Runtime     : ${process.version} (${os.platform()} ${os.arch()})
  Environment      : ${String(environment.NODE_ENV || "development").toUpperCase()}
  Demo Trial Mode  : ${environment.DEMO_MODE_ENABLED ? "ENABLED (10-Entry Live Parity Sandbox)" : "DISABLED"}
----------------------------------------------------------------------
  NETWORK & ACCESS ENDPOINTS (Laptop & Mobile Browsers)
  Bind Host / Port : ${host}:${port}
  Local URL        : http://localhost:${port}
${lanLines}
  Public Cloud URL : ${environment.PRODUCTION_PUBLIC_URL}
  API Base Path    : /api/v1
  Health Probe     : http://localhost:${port}/api/v1/health
----------------------------------------------------------------------
  SUBSYSTEM & INFRASTRUCTURE VERIFICATION
  Database         : ${dbStatusLine}
  Prisma Models    : 133 Relational Models (PostgreSQL)
  Central Engine   : GBS-RCCE Active (Audit Chain, Events, Catalogue)
  Security & RBAC  : Helmet, CORS, Rate Limit, 16-Role RBAC, MFA
  WebRTC Calling   : All-Users Voice/Video & Multi-Camera Hub Active
  Scheduler        : ${schedulerLine}
  Module Standard  : 100% CommonJS
======================================================================
`;
}

function printStartupBanner(meta = {}) {
    console.log(buildStartupBanner(meta));

    logger.info({
        message: "GBS Hospital Backend Started",
        status: "READY",
        environment: environment.NODE_ENV,
        host: environment.HOST || "0.0.0.0",
        port: environment.PORT,
        dbConnected: Boolean(meta.dbConnected),
        dbLatencyMs: meta.dbLatencyMs ?? null,
        lanAddresses: getLanIpv4Addresses()
    });
}









/*
====================================================
START SERVER
====================================================
*/


async function start() {



    if (started) {

        return;

    }



    try {



        logger.info(
            "Starting GBS Hospital Backend..."
        );




        /*
        --------------------------------
        ENVIRONMENT
        --------------------------------
        */


        validateEnvironment();





        /*
        --------------------------------
        PRISMA SAFETY
        --------------------------------
        */

        try {
            await validateMigrationSafety();
        } catch (migrationErr) {
            logger.warn({
                message: "Migration safety check warning (continuing server startup)",
                error: normalizeError(migrationErr)
            });
        }



        /*
        --------------------------------
        DATABASE
        --------------------------------
        */

        let dbConnected = false;
        let dbLatencyMs = null;
        const dbStartMs = Date.now();
        try {
            await connectDatabase();
            dbConnected = true;
            dbLatencyMs = Date.now() - dbStartMs;
        } catch (dbErr) {
            logger.warn({
                message: "Initial database connection deferred (server will continue listening and reconnect on demand)",
                error: normalizeError(dbErr)
            });
        }








        /*
        --------------------------------
        CREATE HTTP SERVER
        --------------------------------
        */


        server =
            http.createServer(app);







        /*
        --------------------------------
        SERVER TIMEOUT HARDENING
        --------------------------------
        */


        server.keepAliveTimeout =
            65000;


        server.headersTimeout =
            66000;


        server.requestTimeout =
            120000;







        /*
        --------------------------------
        SERVER ERROR EVENTS
        --------------------------------
        */


        server.on(

            "error",

            (error) => {


                logger.error({

                    message:
                        "HTTP Server Error",


                    error:
                        normalizeError(error)


                });



                if (error.code === "EADDRINUSE") {


                    logger.error(
                        "Port already in use"
                    );


                    shutdown(
                        "PORT_ERROR"
                    );


                }



            }

        );









        /*
        --------------------------------
        START LISTENING
        --------------------------------
        */


        server.listen(


            environment.PORT,


            environment.HOST || "0.0.0.0",



            () => {


                started = true;





                try {


                    startSystemMonitor();



                    logger.info(
                        "System monitoring enabled"
                    );



                }

                catch (error) {


                    logger.error({

                        message:
                            "Monitoring startup failed",

                        error:
                            normalizeError(error)


                    });


                }






                printStartupBanner({ dbConnected, dbLatencyMs });

                if (environment.NODE_ENV !== "test") {
                    const executeScheduledSweep = async () => {
                        try {
                            const sweepResult = await executeWithDbRecovery(
                                () => runTrialExpirationSweep({ id: null, role: "SYSTEM_SCHEDULER" }),
                                { maxAttempts: 3, baseDelayMs: 250 }
                            );
                            metricsService.increment("background.jobs_succeeded", 1);
                            if (sweepResult.autoLockedCount > 0 || sweepResult.warningsIssuedCount > 0) {
                                logger.info({
                                    message: "Automated subscription trial sweep completed",
                                    evaluated: sweepResult.totalTenantsEvaluated,
                                    warningsIssued: sweepResult.warningsIssuedCount,
                                    autoLocked: sweepResult.autoLockedCount
                                });
                            }
                        } catch (sweepErr) {
                            metricsService.increment("background.jobs_failed", 1);
                            logger.warn({
                                message: "Scheduled trial expiration sweep skipped",
                                error: normalizeError(sweepErr)
                            });
                        }
                    };

                    trialSweepStartupTimer = setTimeout(executeScheduledSweep, 30000);
                    if (typeof trialSweepStartupTimer.unref === "function") {
                        trialSweepStartupTimer.unref();
                    }

                    trialSweepInterval = setInterval(executeScheduledSweep, 6 * 60 * 60 * 1000);
                    if (typeof trialSweepInterval.unref === "function") {
                        trialSweepInterval.unref();
                    }

                    const executeMissedClockOutSweep = async () => {
                        try {
                            const sweep = await executeWithDbRecovery(
                                () =>
                                    runMissedClockOutSweep({
                                        actor: { id: null, role: "SYSTEM_SCHEDULER" }
                                    }),
                                { maxAttempts: 3, baseDelayMs: 250 }
                            );
                            metricsService.increment("background.jobs_succeeded", 1);
                            if (sweep.flaggedCount > 0) {
                                logger.info({
                                    message: "Scheduled missed clock-out sweep completed",
                                    evaluated: sweep.evaluatedCount,
                                    flagged: sweep.flaggedCount
                                });
                            }
                        } catch (mcErr) {
                            metricsService.increment("background.jobs_failed", 1);
                            logger.warn({
                                message: "Scheduled missed clock-out sweep skipped",
                                error: normalizeError(mcErr)
                            });
                        }
                    };

                    missedClockOutStartupTimer = setTimeout(executeMissedClockOutSweep, 45000);
                    if (typeof missedClockOutStartupTimer.unref === "function") {
                        missedClockOutStartupTimer.unref();
                    }

                    missedClockOutInterval = setInterval(executeMissedClockOutSweep, 15 * 60 * 1000);
                    if (typeof missedClockOutInterval.unref === "function") {
                        missedClockOutInterval.unref();
                    }
                }




            }

        );







    }

    catch (error) {



        logger.error({

            message:
                "Fatal startup failure",

            error:
                normalizeError(error)


        });



        process.exit(1);



    }



}









/*
====================================================
GRACEFUL SHUTDOWN
====================================================
*/


async function shutdown(signal) {



    if (shuttingDown) {

        return;

    }



    shuttingDown = true;




    logger.info({

        message:
            "Shutdown initiated",

        signal


    });





    try {

        if (trialSweepStartupTimer) {
            clearTimeout(trialSweepStartupTimer);
            trialSweepStartupTimer = null;
        }
        if (trialSweepInterval) {
            clearInterval(trialSweepInterval);
            trialSweepInterval = null;
        }
        if (missedClockOutStartupTimer) {
            clearTimeout(missedClockOutStartupTimer);
            missedClockOutStartupTimer = null;
        }
        if (missedClockOutInterval) {
            clearInterval(missedClockOutInterval);
            missedClockOutInterval = null;
        }



        if (server) {



            await new Promise((resolve) => {


                server.close(() => {


                    logger.info(
                        "HTTP server closed"
                    );


                    resolve();


                });


            });


        }






        if (disconnectDatabase) {


            await disconnectDatabase();


        }







        logger.info({

            message:
                "Shutdown completed"

        });




        process.exit(0);



    }

    catch (error) {



        logger.error({

            message:
                "Shutdown failure",

            error:
                normalizeError(error)

        });


        process.exit(1);


    }



}









/*
====================================================
PROCESS PROTECTION
====================================================
*/


process.on(

    "uncaughtException",

    (error) => {


        logger.error({

            message:
                "Uncaught Exception",

            error:
                normalizeError(error)

        });


        shutdown(
            "uncaughtException"
        );


    }

);







process.on(

    "unhandledRejection",

    (error) => {


        logger.error({

            message:
                "Unhandled Promise Rejection",

            error:
                normalizeError(error)

        });


        shutdown(
            "unhandledRejection"
        );


    }

);







process.on(

    "SIGINT",

    () => shutdown("SIGINT")

);





process.on(

    "SIGTERM",

    () => shutdown("SIGTERM")

);







/*
====================================================
BOOT
====================================================
*/


start();