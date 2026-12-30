"use strict";

/*
================================================================================
PHASE 56: FOLDER 6 — PAYMENT ENGINE EXTENSIONS, METHOD TOGGLES, WEBHOOK RETRY,
EXPIRY, RECONCILIATION, PATIENT FINANCIAL CLEARANCE & ITEMIZED RECEIPTS
================================================================================
*/

const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const request = require("supertest");

const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");
const { environment } = require("../src/config/environment");
const adapter = require("../src/core/integration/payment-gateway.adapter");
const paymentsService = require("../src/modules/payments/payments.service");

describe("Phase 56: Folder 6 Payment Engine Extensions & Full Scenario Verification", () => {
    const prevPaystackSecret = process.env.PAYSTACK_SECRET_KEY;
    const prevWebhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;

    let devUser;
    let adminUser;
    let devToken;
    let adminToken;
    let adminOtherHospitalToken;

    let hospitalA;
    let hospitalB;
    let patientA;
    let encounterA;
    let billA;

    const createdTxIds = [];
    const createdWebhookIds = [];

    beforeAll(async () => {
        process.env.PAYSTACK_SECRET_KEY = "sk_test_phase56_paystack_secret_key";
        process.env.PAYSTACK_WEBHOOK_SECRET = "sk_test_phase56_paystack_webhook_secret_key";

        [devUser, adminUser] = await Promise.all([
            prisma.user.findFirst({ where: { email: "gabosei48@gmail.com" }, include: { role: true } }),
            prisma.user.findFirst({ where: { role: { name: "ADMINISTRATOR" } }, include: { role: true } })
        ]);

        const jwtSecret = environment.JWT_SECRET || process.env.JWT_SECRET;
        if (!devUser || !adminUser || !jwtSecret) {
            throw new Error("Seeded Developer/Admin users and JWT_SECRET are required for Phase 56.");
        }

        const suffix = String(Date.now()).slice(-6);
        hospitalA = await prisma.hospital.create({
            data: {
                name: `Phase56 Hospital Alpha ${suffix}`,
                code: `P56-A-${suffix}`,
                country: "Ghana",
                city: "Accra"
            }
        });
        hospitalB = await prisma.hospital.create({
            data: {
                name: `Phase56 Hospital Beta ${suffix}`,
                code: `P56-B-${suffix}`,
                country: "Ghana",
                city: "Tamale"
            }
        });

        patientA = await prisma.patient.create({
            data: {
                hospitalId: hospitalA.id,
                patientNumber: `MRN-P56-${suffix}`,
                firstName: "Abena",
                lastName: "Mensah",
                gender: "FEMALE",
                phone: "0201234567",
                email: `abena.p56.${suffix}@example.com`
            }
        });

        encounterA = await prisma.patientEncounter.create({
            data: {
                hospitalId: hospitalA.id,
                patientId: patientA.id,
                encounterNumber: `ENC-P56-${suffix}`,
                encounterType: "OUTPATIENT",
                status: "OPEN"
            }
        });

        billA = await prisma.patientBill.create({
            data: {
                encounterId: encounterA.id,
                patientId: patientA.id,
                billNumber: `BILL-P56-${suffix}`,
                grossAmount: 240.0,
                patientPayableAmount: 240.0,
                paidAmount: 0.0,
                balanceDue: 240.0,
                amount: 240.0,
                paymentStatus: "UNPAID",
                description: "Telecel/AT Sandbox Diagnostic Panel",
                items: {
                    create: [
                        {
                            category: "CONSULTATION",
                            serviceName: "Specialist Physician Consultation",
                            unitPrice: 120.0,
                            quantity: 1,
                            totalAmount: 120.0
                        },
                        {
                            category: "LABORATORY",
                            serviceName: "Comprehensive Blood Count & Malaria Panel",
                            unitPrice: 120.0,
                            quantity: 1,
                            totalAmount: 120.0
                        }
                    ]
                }
            }
        });

        await prisma.clinicalWorkflow.create({
            data: {
                encounterId: encounterA.id,
                currentStage: "BILLING",
                status: "ACTIVE"
            }
        });

        devToken = jwt.sign(
            { id: devUser.id, email: devUser.email, role: "DEVELOPER" },
            jwtSecret,
            { algorithm: "HS256", expiresIn: "1h" }
        );
        adminToken = jwt.sign(
            { id: adminUser.id, email: adminUser.email, role: "ADMINISTRATOR", hospitalId: hospitalA.id },
            jwtSecret,
            { algorithm: "HS256", expiresIn: "1h" }
        );
        adminOtherHospitalToken = jwt.sign(
            { id: adminUser.id, email: adminUser.email, role: "ADMINISTRATOR", hospitalId: hospitalB.id },
            jwtSecret,
            { algorithm: "HS256", expiresIn: "1h" }
        );
    }, 30000);

    afterAll(async () => {
        await paymentsService.updateDeveloperPaymentMethods(
            {
                methods: {
                    MTN_MOMO: true,
                    TELECEL_CASH: true,
                    AT_MONEY: true,
                    VISA: true,
                    MASTERCARD: true,
                    BANK_TRANSFER: true,
                    BANK_DEPOSIT: true
                }
            },
            { id: devUser.id, role: "DEVELOPER" }
        ).catch(() => {});

        if (prevPaystackSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
        else process.env.PAYSTACK_SECRET_KEY = prevPaystackSecret;

        if (prevWebhookSecret === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
        else process.env.PAYSTACK_WEBHOOK_SECRET = prevWebhookSecret;

        if (createdWebhookIds.length > 0) {
            await prisma.paymentWebhookEvent.deleteMany({ where: { id: { in: createdWebhookIds } } }).catch(() => {});
        }
        if (createdTxIds.length > 0) {
            await prisma.paymentTransaction.deleteMany({ where: { id: { in: createdTxIds } } }).catch(() => {});
        }
        if (hospitalA || hospitalB) {
            await prisma.hospital.deleteMany({
                where: { id: { in: [hospitalA?.id, hospitalB?.id].filter(Boolean) } }
            }).catch(() => {});
        }
    });

    test("1. Developer-only payment method toggles hide disabled methods and enforce 403 PAYMENT_METHOD_DISABLED on initiation", async () => {
        const forbiddenToggle = await request(app)
            .patch("/api/v1/payments/developer/methods")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ methods: { AT_MONEY: false } });
        expect(forbiddenToggle.statusCode).toBe(403);

        const disableAt = await request(app)
            .patch("/api/v1/payments/developer/methods")
            .set("Authorization", `Bearer ${devToken}`)
            .send({ methods: { AT_MONEY: false } });
        expect(disableAt.statusCode).toBe(200);
        expect(disableAt.body.data.methodStates.AT_MONEY).toBe(false);

        const publicProviders = await request(app).get("/api/v1/payments/providers");
        expect(publicProviders.statusCode).toBe(200);
        expect(publicProviders.body.data.methods.some((m) => m.code === "AT_MONEY")).toBe(false);

        const blockedInit = await request(app)
            .post("/api/v1/payments/initiate")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                billId: billA.id,
                amount: 100,
                paymentMethod: "AT_MONEY",
                phone: "0271234567"
            });
        expect(blockedInit.statusCode).toBe(403);
        expect(blockedInit.body.code).toBe("PAYMENT_METHOD_DISABLED");

        const reEnableAt = await request(app)
            .patch("/api/v1/payments/developer/methods")
            .set("Authorization", `Bearer ${devToken}`)
            .send({ methods: { AT_MONEY: true } });
        expect(reEnableAt.statusCode).toBe(200);
        expect(reEnableAt.body.data.methodStates.AT_MONEY).toBe(true);
    });

    test("2. Telecel Cash & AT Money sandbox initiation + Paystack server verification settles bill, advances patient clearance & includes itemized receipt", async () => {
        expect(adapter.validateGhanaMomoPhone("0201234567", "TELECEL_CASH").valid).toBe(true);
        expect(adapter.validateGhanaMomoPhone("0271234567", "AT_MONEY").valid).toBe(true);

        const adminActor = { id: adminUser.id, role: "ADMINISTRATOR", hospitalId: hospitalA.id, email: adminUser.email };

        // Step A: Telecel Cash sandbox initiation -> Paystack OTP / phone action required
        const telecelInit = await paymentsService.initiatePayment(
            {
                billId: billA.id,
                amount: 120.0,
                paymentMethod: "TELECEL_CASH",
                phone: "0201234567",
                preferredProvider: "PAYSTACK"
            },
            adminActor,
            {
                fetchImpl: async () => ({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        status: true,
                        data: {
                            status: "send_otp",
                            reference: "PSTK-TELECEL-01",
                            display_text: "Enter approval prompt on your Telecel Cash handset."
                        }
                    })
                })
            }
        );
        createdTxIds.push(telecelInit.transaction.id);
        expect(telecelInit.transaction.status).toBe("REQUIRES_CUSTOMER_ACTION");
        expect(telecelInit.transaction.provider).toBe("PAYSTACK");

        // Step B: Verify against Paystack sandbox response -> partial settlement & PARTIAL_CLEARANCE
        const telecelVerified = await paymentsService.verifyTransactionStatus(
            telecelInit.transaction.transactionRef,
            adminActor,
            {
                fetchImpl: async () => ({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        status: true,
                        data: {
                            status: "success",
                            reference: telecelInit.transaction.transactionRef,
                            amount: 12000,
                            currency: "GHS"
                        }
                    })
                })
            }
        );
        expect(telecelVerified.verified).toBe(true);
        expect(telecelVerified.clearance.clearanceStatus).toBe("PARTIAL_CLEARANCE");
        expect(telecelVerified.clearance.eligibleDischargeBillingClearance).toBe(false);

        // Step C: AT Money settlement for remaining GHS 120 -> CLEARED + ClinicalWorkflow BILLING -> DISCHARGE
        const atInit = await paymentsService.initiatePayment(
            {
                billId: billA.id,
                amount: 120.0,
                paymentMethod: "AT_MONEY",
                phone: "0271234567",
                preferredProvider: "PAYSTACK"
            },
            adminActor,
            {
                fetchImpl: async () => ({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        status: true,
                        data: {
                            status: "pay_offline",
                            reference: "PSTK-AT-02",
                            display_text: "Authorize AirtelTigo Money prompt on your phone."
                        }
                    })
                })
            }
        );
        createdTxIds.push(atInit.transaction.id);

        const atVerified = await paymentsService.verifyTransactionStatus(
            atInit.transaction.transactionRef,
            adminActor,
            {
                fetchImpl: async () => ({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        status: true,
                        data: {
                            status: "success",
                            reference: atInit.transaction.transactionRef,
                            amount: 12000,
                            currency: "GHS"
                        }
                    })
                })
            }
        );
        expect(atVerified.verified).toBe(true);
        expect(atVerified.clearance.clearanceStatus).toBe("CLEARED");
        expect(atVerified.clearance.eligibleDischargeBillingClearance).toBe(true);

        const wf = await prisma.clinicalWorkflow.findUnique({ where: { encounterId: encounterA.id } });
        expect(wf.currentStage).toBe("DISCHARGE");

        // Verify clearance HTTP endpoint + cross-hospital 403 + itemized receipt
        const clearanceRes = await request(app)
            .get(`/api/v1/payments/clearance/${patientA.id}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(clearanceRes.statusCode).toBe(200);
        expect(clearanceRes.body.data.clearanceStatus).toBe("CLEARED");

        const crossHospitalClearance = await request(app)
            .get(`/api/v1/payments/clearance/${patientA.id}`)
            .set("Authorization", `Bearer ${adminOtherHospitalToken}`);
        expect(crossHospitalClearance.statusCode).toBe(403);

        const rcptRes = await request(app)
            .get(`/api/v1/payments/receipts/${atInit.transaction.transactionRef}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(rcptRes.statusCode).toBe(200);
        expect(rcptRes.body.data.billSummary.items.length).toBe(2);
        expect(rcptRes.body.data.institution.logoUrl).toBeTruthy();
    });

    test("3. Failed webhook retry recovers missed payment cleanly while blocking forged-signature retries", async () => {
        const bankBill = await prisma.patientBill.create({
            data: {
                encounterId: encounterA.id,
                patientId: patientA.id,
                billNumber: `BILL-P56-WH-${Date.now().toString().slice(-5)}`,
                grossAmount: 80.0,
                patientPayableAmount: 80.0,
                paidAmount: 0.0,
                balanceDue: 80.0,
                amount: 80.0,
                paymentStatus: "UNPAID",
                description: "Webhook Retry Test Bill"
            }
        });

        const txInit = await request(app)
            .post("/api/v1/payments/initiate")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ billId: bankBill.id, amount: 80.0, paymentMethod: "BANK_DEPOSIT" });
        expect(txInit.statusCode).toBe(201);
        const pendingTx = txInit.body.data.transaction;
        createdTxIds.push(pendingTx.id);

        // Create a forged-signature webhook log -> retry MUST be rejected (403)
        const invalidWh = await prisma.paymentWebhookEvent.create({
            data: {
                provider: "PAYSTACK",
                eventId: `INVALID-P56-${Date.now()}`,
                eventType: "charge.success",
                transactionRef: pendingTx.transactionRef,
                signatureValid: false,
                processed: false,
                status: "REJECTED_INVALID_SIGNATURE",
                payload: { event: "charge.success", data: { reference: pendingTx.transactionRef, amount: 8000, currency: "GHS" } }
            }
        });
        createdWebhookIds.push(invalidWh.id);

        const retryInvalidRes = await request(app)
            .post(`/api/v1/payments/developer/webhooks/${invalidWh.id}/retry`)
            .set("Authorization", `Bearer ${devToken}`);
        expect(retryInvalidRes.statusCode).toBe(403);
        expect(retryInvalidRes.body.code).toBe("CANNOT_RETRY_INVALID_SIGNATURE");

        // Create a verified-signature FAILED webhook (simulating transient DB error before completion)
        const mockPaystackEventIdNum = Number(String(Date.now()).slice(-7));
        const validFailedWh = await prisma.paymentWebhookEvent.create({
            data: {
                provider: "PAYSTACK",
                eventId: `PAYSTACK:charge.success:${mockPaystackEventIdNum}`,
                eventType: "charge.success",
                transactionRef: pendingTx.transactionRef,
                signatureValid: true,
                processed: false,
                status: "FAILED",
                errorMessage: "Simulated transient timeout before retry",
                payload: {
                    event: "charge.success",
                    data: {
                        id: mockPaystackEventIdNum,
                        reference: pendingTx.transactionRef,
                        amount: 8000,
                        currency: "GHS"
                    }
                }
            }
        });
        createdWebhookIds.push(validFailedWh.id);

        const retryValidRes = await request(app)
            .post(`/api/v1/payments/developer/webhooks/${validFailedWh.id}/retry`)
            .set("Authorization", `Bearer ${devToken}`);
        expect(retryValidRes.statusCode).toBe(200);
        expect(retryValidRes.body.data.status).toBe("SUCCESSFUL");

        // Second retry must prevent duplicate credit
        const secondRetry = await request(app)
            .post(`/api/v1/payments/developer/webhooks/${validFailedWh.id}/retry`)
            .set("Authorization", `Bearer ${devToken}`);
        expect(secondRetry.statusCode).toBe(200);
        expect(secondRetry.body.data.alreadyProcessed).toBe(true);
    });

    test("4. Expired transaction transition, missing-notification reconciliation & date-filtered financial reports", async () => {
        const expTx = await prisma.paymentTransaction.create({
            data: {
                transactionRef: `GBS-PAY-EXP-${Date.now()}`,
                channel: "PATIENT_BILL",
                provider: "PAYSTACK",
                paymentMethod: "MTN_MOMO",
                status: "PENDING",
                amount: 60.0,
                currency: "GHS",
                purpose: "Expired Authorization Verification Test",
                hospitalId: hospitalA.id,
                patientId: patientA.id,
                billId: billA.id,
                expiresAt: new Date(Date.now() - 60 * 60 * 1000) // Already expired 1h ago
            }
        });
        createdTxIds.push(expTx.id);

        const verifyExp = await paymentsService.verifyTransactionStatus(
            expTx.transactionRef,
            { id: adminUser.id, role: "ADMINISTRATOR", hospitalId: hospitalA.id },
            {
                fetchImpl: async () => ({
                    ok: true,
                    status: 200,
                    json: async () => ({
                        status: true,
                        data: { status: "pending", reference: expTx.transactionRef, amount: 6000, currency: "GHS" }
                    })
                })
            }
        );
        expect(verifyExp.verified).toBe(false);
        expect(verifyExp.expired).toBe(true);
        expect(verifyExp.transaction.status).toBe("EXPIRED");

        const batchReconcile = await request(app)
            .post("/api/v1/payments/reconcile-pending")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ limit: 10 });
        expect(batchReconcile.statusCode).toBe(200);
        expect(typeof batchReconcile.body.data.checked).toBe("number");

        const todayStr = new Date().toISOString().slice(0, 10);
        const repRes = await request(app)
            .get(`/api/v1/payments/reports?period=daily&startDate=${todayStr}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(repRes.statusCode).toBe(200);
        expect(repRes.body.data.appliedFilter.period).toBe("daily");
        expect(repRes.body.data.verifiedRevenue.quarterly).toBeDefined();
        expect(Array.isArray(repRes.body.data.filteredPeriod.transactions)).toBe(true);
    });
});
