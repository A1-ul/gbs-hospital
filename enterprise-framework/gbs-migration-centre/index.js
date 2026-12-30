"use strict";

/*
================================================================================
GBS COMPANY — DATA MIGRATION CENTRE
SHARED ENTERPRISE INFRASTRUCTURE EXPORT (CommonJS Only)
Reusable central migration service serving GBS products through adapters.
LOCATION: enterprise-framework/gbs-migration-centre/index.js
================================================================================
*/

const productAdapters = require("./product-adapters.engine");
const documentScanner = require("./document-scanner.engine");
const profilerAndTransformer = require("./profiler-and-transformer.engine");
const lifecycleGovernance = require("./lifecycle-governance.engine");

module.exports = {
    ...productAdapters,
    ...documentScanner,
    ...profilerAndTransformer,
    ...lifecycleGovernance
};
