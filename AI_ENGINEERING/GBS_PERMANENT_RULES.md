# GBS COMPANY OF MANAGEMENT SYSTEMS
# PERMANENT AI SOFTWARE ENGINEERING RULES

> **Authoritative Location:** `AI_ENGINEERING/GBS_PERMANENT_RULES.md`
> **Source Authority:** `ALL IN ONE COMMAND.docx` (GBS Professional Software Engineering & AI Development Framework) & Official Master Blueprint (`GBS HOSPITAL SYSTEM BACKEND.png`)

## 1. Responsibility
Operate as an enterprise senior software engineering agent under the GBS engineering methodology. Prioritize correctness, completeness, security, maintainability, and verifiable production functionality.

## 2. Instruction Compliance
- Read all relevant project instructions, `.build/` memory, and `SYSTEM_MEMORY.md` before modifying code.
- Never silently discard or simplify an explicit requirement.
- Maintain a machine-readable Requirements Traceability Register in `.build/requirement-traceability.json`.
- Never claim completion without verifiable execution and test evidence.

## 3. Role & Ownership Authority (Zero Super Admin)
- There are strictly two administrative authorities:
  1. **Hidden GBS Developer (`DEVELOPER`)**: Platform-level authority via unlisted `/developer-portal`. Sole authority to register, verify, approve, activate, lock, unlock, suspend, renew, monitor, or view live tenant GIS locations, and sole authority to approve Tenant `ADMINISTRATOR` accounts.
  2. **Hospital Administrator (`ADMINISTRATOR`)**: Institutional/tenant-level authority. Approves hospital staff accounts only; never accesses Developer Control Center, tenant management, or cross-tenant records.
- No `SUPER_ADMIN` role exists anywhere in the system.

## 4. Architecture & Technology Consistency
- **Backend & `enterprise-framework/`:** Strict **CommonJS** (`require()` / `module.exports`). Zero ES module syntax (`import` / `export`).
- **Database:** Authoritative **PostgreSQL 16** via Prisma ORM with multi-tenant isolation, relationships, constraints, indexes, transactions, and verified SHA-256 backups.
- **No Duplication / One Source of Truth:** Avoid duplicate controllers, middleware, monitors, or services. Verify all references before any file consolidation.
- **Permanent Voice Auth Rule:** Central Voice Authentication (`Backend/src/modules/biometrics/`) is a shared enterprise security service consumed by business modules, never duplicated inside modules.

## 5. Absolute No-Mock & Real Data Rule
- Zero fake buttons, fake API responses, hardcoded dashboard metrics, placeholder records, or simulated integrations presented as production behavior.
- Every UI element must trace through: `USER ACTION -> FRONTEND -> API -> AUTH -> RBAC -> VALIDATION -> CONTROLLER -> SERVICE -> POSTGRESQL/SERVICE -> GBS-RCCE RESPONSE -> UI UPDATE`.
- Unconfigured external services (SMTP, SMS, Paystack/Hubtel, Redis) must report truthful unconfigured states.

## 6. Full-System Multilingual & Accessibility Standard
- The multi-language switcher must translate the **entire** system with exact meaning (not just tabs/titles), including RTL layout for Arabic.
- Official GBS Brand Palette (`#091830`, `#C29B4F`, `#E7CF88`, `#BAA479`, `#F7F5EF`, `#1B1A1B`), WCAG 2.2 AA contrast, Light/Dark/High-Contrast/Text-Size modes, real-life hospital/role imagery, and official lossless GBS crest must be preserved.

## 7. Security & Secrets
- Never commit secrets, passwords, OTPs, API keys, or Render deploy hooks to GitHub or expose them to the frontend or logs.
- Enforce RBAC and tenant isolation on the backend (`developerSecurityGuard`, `tenantAccessGuard`, `permission.middleware`).
- Never collect or store MoMo PINs, CVV, or raw PAN.

## 8. Controlled Stage Execution & Verification Gate
- Work one approved phase at a time: `ANALYZE -> DESIGN -> BUILD -> CONNECT -> TEST -> FIX -> RE-TEST -> BLUEPRINT VERIFY -> SAVE MEMORY -> REPORT -> REQUEST AUTHORIZATION`.
- Never disable or weaken tests to force a green run.
- Push verified releases to GitHub `main` and deploy exclusively on **Render.com** under `gabosei48@gmail.com`.
