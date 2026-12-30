import React, { useState, useEffect, useRef } from 'react';
import {
  Database, UploadCloud, RefreshCw, CheckCircle, AlertTriangle,
  RotateCcw, FileText, Settings, ArrowRight, Play, Eye,
  Layers, ShieldAlert, Cpu, Download, Sparkles, X, ChevronRight,
  ScanLine, Camera, ShieldCheck, HardDrive, Award, Bug
} from 'lucide-react';
import { api } from '../../services/api.service';
import { useLocale } from '../../context/LocaleContext';

export default function MigrationView({ onNavigateDetail, currentUser, facilityBranding }) {
  const { t } = useLocale();
  const openDetail = (payload) => {
    const fn = onNavigateDetail || (typeof window !== 'undefined' ? window.gbsNavigateDetail : null);
    if (typeof fn === 'function') fn(payload);
  };

  const [activeTab, setActiveTab] = useState('PIPELINE'); // PIPELINE, SCANNER, JOBS, TEMPLATES, TELEMETRY
  const [telemetry, setTelemetry] = useState(null);
  const [catalogs, setCatalogs] = useState({
    supportedSources: [],
    targetEntities: {},
    gbsProducts: [],
    recordCategories: [],
    canonicalStatuses: []
  });
  const [jobs, setJobs] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Active Wizard Pipeline State (Steps 1-4 covering Folder 4 Phases 2-18)
  const [wizardStep, setWizardStep] = useState(1);
  const [activeJob, setActiveJob] = useState(null);
  const [detectedHeaders, setDetectedHeaders] = useState([]);
  const [columnMappings, setColumnMappings] = useState({});
  const [transformationRules, setTransformationRules] = useState({
    normalizeDates: true,
    normalizeCurrency: true,
    trimWhitespace: true,
    uppercaseCodes: true
  });
  const [validationSummary, setValidationSummary] = useState(null);
  const [sampleItems, setSampleItems] = useState([]);

  // Governance Reports for Active Job
  const [profilingReport, setProfilingReport] = useState(null);
  const [roleMappingReport, setRoleMappingReport] = useState(null);
  const [integrityReport, setIntegrityReport] = useState(null);
  const [testMigrationReport, setTestMigrationReport] = useState(null);
  const [backupSnapshot, setBackupSnapshot] = useState(null);
  const [reconciliationReport, setReconciliationReport] = useState(null);
  const [cutoverState, setCutoverState] = useState(null);
  const [certificateData, setCertificateData] = useState(null);
  const [jobIssues, setJobIssues] = useState([]);

  // Upload & Project Initiation Form (Zero hardcoded fake entries)
  const [uploadForm, setUploadForm] = useState({
    targetEntity: 'PATIENTS',
    sourceType: 'CSV',
    fileName: '',
    rawData: '',
    institutionName: facilityBranding?.hospitalName || '',
    gbsProduct: 'GBS_HOSPITAL',
    legacySystemName: '',
    sourceDatabaseType: '',
    authorizedRepName: currentUser ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() : '',
    recordCategory: 'ACTIVE_OPERATIONAL'
  });

  // Document Scanner & Format-Aware Extractor State (Folder 4 Page 2, 9-10)
  const [scanForm, setScanForm] = useState({
    fileName: '',
    preferredFormat: 'AUTO',
    targetEntity: 'PATIENTS',
    documentText: '',
    fileDataUrl: ''
  });
  const [scanResult, setScanResult] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [scannerCameraActive, setScannerCameraActive] = useState(false);

  // Governance Inputs
  const [saveTemplateName, setSaveTemplateName] = useState('');
  const [duplicateStrategy, setDuplicateStrategy] = useState('SKIP');
  const [pendingRollbackJobId, setPendingRollbackJobId] = useState(null);
  const [cutoverForm, setCutoverForm] = useState({
    acceptedBy: currentUser ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() : '',
    deltaRecordsSynced: 0,
    legacySystemReadOnlyConfirmed: true,
    approveWithExceptions: false,
    exceptionNotes: ''
  });
  const [issueForm, setIssueForm] = useState({ title: '', description: '', severity: 'MEDIUM' });

  useEffect(() => {
    fetchCatalogs();
    fetchTelemetry();
    fetchJobs();
    fetchTemplates();
    return () => stopScannerCamera();
  }, []);

  const stopScannerCamera = () => {
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      } catch (_e) {}
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch (_e) {}
    }
    setScannerCameraActive(false);
  };

  const fetchCatalogs = async () => {
    try {
      const res = await api.getMigrationCatalogs();
      if (res && res.data) setCatalogs(res.data);
    } catch (_err) {}
  };

  const fetchTelemetry = async () => {
    try {
      const res = await api.getMigrationTelemetry();
      if (res && res.data) setTelemetry(res.data);
    } catch (_err) {}
  };

  const fetchJobs = async () => {
    try {
      const res = await api.getMigrationJobs();
      if (res && res.data) setJobs(res.data);
    } catch (_err) {}
  };

  const fetchTemplates = async () => {
    try {
      const res = await api.getMigrationTemplates();
      if (res && res.data) setTemplates(res.data);
    } catch (_err) {}
  };

  const hydrateJobState = async (jobId) => {
    try {
      const res = await api.getMigrationJob(jobId);
      if (res && res.data) {
        const j = res.data;
        setActiveJob(j);
        setProfilingReport(j.profilingReport || null);
        setRoleMappingReport(j.roleMapping || null);
        setIntegrityReport(j.integrityReport || null);
        setTestMigrationReport(j.testMigration || null);
        setBackupSnapshot(j.backupSnapshot || null);
        setReconciliationReport(j.reconciliationReport || null);
        setCutoverState(j.cutoverState || null);
        setJobIssues(Array.isArray(j.migrationIssues) ? j.migrationIssues : []);
      }
    } catch (_e) {}
  };

  // Document Scanner Live Camera Start
  const handleStartScannerCamera = async () => {
    stopScannerCamera();
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        throw new Error('Live camera scanning is not supported in this browser; upload a file or paste scanned OCR text.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      setScannerCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Could not start document scanner camera.' });
    }
  };

  const handleCaptureScannedPage = () => {
    const vid = videoRef.current;
    if (!vid || !scannerCameraActive) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth || 1024;
    canvas.height = vid.videoHeight || 768;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setScanForm((prev) => ({
      ...prev,
      fileName: prev.fileName || `scanned_doc_${new Date().toISOString().slice(0, 10)}.jpg`,
      fileDataUrl: dataUrl
    }));
    stopScannerCamera();
    setFeedback({ type: 'success', text: 'Document page captured. Add OCR text or run Format-Aware Scan & Extract.' });
  };

  const handleScanAndExtract = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.scanMigrationDocument(scanForm);
      if (res && res.data) {
        setScanResult(res.data);
        setFeedback({
          type: res.data.extracted ? 'success' : 'info',
          text: res.data.extracted
            ? `Extracted ${res.data.records?.length || 0} record(s) as ${res.data.detectedFormat} (SHA-256 archived). Human verification required before migration.`
            : (res.data.warnings?.[0] || 'Document archived; OCR transcription required for structured extraction.')
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Document extraction failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleTransferScannedToPipeline = () => {
    if (!scanResult || !scanResult.records || scanResult.records.length === 0) return;
    setUploadForm((prev) => ({
      ...prev,
      targetEntity: scanForm.targetEntity || prev.targetEntity,
      sourceType: 'SCANNED_DOCUMENT',
      fileName: scanForm.fileName || 'scanned_document_extract.json',
      rawData: JSON.stringify(scanResult.records, null, 2),
      recordCategory: prev.targetEntity === 'ARCHIVED_DOCUMENTS' ? 'ARCHIVED_DOCUMENT' : 'HISTORICAL_RECORD'
    }));
    setActiveTab('PIPELINE');
    setWizardStep(1);
    setFeedback({
      type: 'success',
      text: `Loaded ${scanResult.records.length} scanned record(s) into Migration Pipeline Step 1 for institutional validation.`
    });
  };

  // 1. Initialize Upload & Auto-Profile
  const handleInitializeJob = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.initializeMigrationJob(uploadForm);
      if (res && res.success) {
        setActiveJob(res.data.job);
        setDetectedHeaders(res.data.detectedHeaders || []);
        setProfilingReport(res.data.profilingReport || res.data.job?.profilingReport || null);
        setRoleMappingReport(null);
        setIntegrityReport(null);
        setTestMigrationReport(null);
        setBackupSnapshot(null);
        setReconciliationReport(null);
        setCutoverState(null);
        setCertificateData(null);
        setJobIssues([]);

        const spec = catalogs.targetEntities[uploadForm.targetEntity];
        const initialMap = {};
        if (spec && spec.fields) {
          spec.fields.forEach((f) => {
            const matchedHeader = res.data.detectedHeaders.find(
              (h) =>
                h.toLowerCase() === f.key.toLowerCase() ||
                h.toLowerCase().includes(f.key.toLowerCase()) ||
                f.key.toLowerCase().includes(h.toLowerCase())
            );
            if (matchedHeader) initialMap[f.key] = matchedHeader;
          });
        }
        setColumnMappings(initialMap);
        setWizardStep(2);
        setFeedback({
          type: 'success',
          text: `Job ${res.data.job.jobCode} initialized & 7-category Source Profiling complete (${res.data.totalRecords} records).`
        });
        fetchJobs();
        fetchTelemetry();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Initialization failed' });
    } finally {
      setLoading(false);
    }
  };

  // 2. Apply Column Mappings, Deterministic Transformations & Validate
  const handleApplyMapping = async () => {
    if (!activeJob) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.applyMappingAndValidate(activeJob.id, {
        columnMappings,
        transformationRules,
        saveAsTemplate: !!saveTemplateName.trim(),
        templateName: saveTemplateName.trim() || undefined
      });
      if (res && res.success) {
        setActiveJob(res.data.job);
        setValidationSummary(res.data.summary);
        setSampleItems(res.data.sampleItems || []);
        setWizardStep(3);
        setFeedback({
          type: 'success',
          text: `Mapping & normalization complete: ${res.data.summary.valid} valid, ${res.data.summary.duplicate} duplicates, ${res.data.summary.invalid} invalid.`
        });
        fetchJobs();
        fetchTelemetry();
        if (saveTemplateName.trim()) fetchTemplates();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Validation failed' });
    } finally {
      setLoading(false);
    }
  };

  // Phase 6/7/10/11 Governance Gates
  const handleRunRoleMapping = async () => {
    if (!activeJob) return;
    setLoading(true);
    try {
      const res = await api.mapMigrationRoles(activeJob.id, {});
      if (res?.data?.roleMapping) {
        setRoleMappingReport(res.data.roleMapping);
        setFeedback({ type: 'success', text: `Evaluated least-privilege role mapping (${res.data.roleMapping.evaluatedCount} roles).` });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Role mapping failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleRunIntegrityCheck = async () => {
    if (!activeJob) return;
    setLoading(true);
    try {
      const res = await api.checkMigrationIntegrity(activeJob.id);
      if (res?.data?.integrityReport) {
        setIntegrityReport(res.data.integrityReport);
        setFeedback({
          type: res.data.integrityReport.passed ? 'success' : 'error',
          text: `Referential Integrity Check: valid=${res.data.integrityReport.validRelationships}, orphans=${res.data.integrityReport.orphanedRecords}, crossTenantRisks=${res.data.integrityReport.crossTenantRisks}.`
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Integrity check failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleRunTestSandbox = async () => {
    if (!activeJob) return;
    setLoading(true);
    try {
      const res = await api.runMigrationTestSandbox(activeJob.id, { sampleSize: 5 });
      if (res?.data?.testMigration) {
        setTestMigrationReport(res.data.testMigration);
        setFeedback({
          type: res.data.testMigration.passed ? 'success' : 'error',
          text: `Isolated Test Migration completed (${res.data.testMigration.testedRecordsCount} sample rows, zero production writes).`
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Test migration failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBackupCheckpoint = async () => {
    if (!activeJob) return;
    setLoading(true);
    try {
      const res = await api.createMigrationBackupCheckpoint(activeJob.id, {});
      if (res?.data?.backupSnapshot) {
        setBackupSnapshot(res.data.backupSnapshot);
        setFeedback({
          type: 'success',
          text: `Verified pre-migration backup ${res.data.backupSnapshot.backupFilename} (${res.data.backupSnapshot.totalRecordsBackedUp} records, SHA-256 verified).`
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Backup checkpoint failed' });
    } finally {
      setLoading(false);
    }
  };

  // 3. Human Approval Gate
  const handleApproveJob = async () => {
    if (!activeJob) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.approveMigrationJob(activeJob.id);
      if (res && res.success) {
        setActiveJob(res.data);
        setFeedback({ type: 'success', text: `Job ${res.data.jobCode} approved for production execution.` });
        fetchJobs();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Approval failed' });
    } finally {
      setLoading(false);
    }
  };

  // 4. Execute Production Import
  const handleExecuteImport = async () => {
    if (!activeJob) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.executeMigrationImport(activeJob.id, { duplicateStrategy });
      if (res && res.success) {
        setActiveJob(res.data.job);
        setWizardStep(4);
        setFeedback({ type: 'success', text: `Import complete! ${res.data.summary.imported} records committed to PostgreSQL.` });
        fetchJobs();
        fetchTelemetry();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Import execution failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleResumeJob = async (jobId) => {
    const targetId = jobId || activeJob?.id;
    if (!targetId) return;
    setLoading(true);
    try {
      const res = await api.resumeMigrationJob(targetId, { duplicateStrategy });
      if (res?.data?.job) {
        setActiveJob(res.data.job);
        setFeedback({
          type: 'success',
          text: `Safe idempotent resume finished: ${res.data.summary.imported} imported (${res.data.summary.resumedIdempotentSkipped} preserved without duplication).`
        });
        fetchJobs();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Resume failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleReconcile = async (jobId) => {
    const targetId = jobId || activeJob?.id;
    if (!targetId) return;
    setLoading(true);
    try {
      const res = await api.reconcileMigrationJob(targetId);
      if (res?.data?.reconciliationReport) {
        setReconciliationReport(res.data.reconciliationReport);
        await hydrateJobState(targetId);
        setFeedback({
          type: res.data.reconciliationReport.passed ? 'success' : 'error',
          text: `Reconciliation ${res.data.reconciliationReport.passed ? 'PASSED' : 'FLAGGED DISCREPANCIES'}: imported=${res.data.reconciliationReport.counts.importedCount}, verified=${res.data.reconciliationReport.counts.verifiedDestinationCount}.`
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Reconciliation failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleCutover = async () => {
    if (!activeJob) return;
    setLoading(true);
    try {
      const res = await api.cutoverMigrationJob(activeJob.id, cutoverForm);
      if (res?.data?.cutoverState) {
        setCutoverState(res.data.cutoverState);
        await hydrateJobState(activeJob.id);
        fetchJobs();
        setFeedback({
          type: 'success',
          text: `Institutional cutover finalized (${res.data.lifecycleStage})! Legacy environment locked read-only=${res.data.cutoverState.legacySystemReadOnlyConfirmed}.`
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Cutover failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleLoadCertificate = async (jobId) => {
    const targetId = jobId || activeJob?.id;
    if (!targetId) return;
    setLoading(true);
    try {
      const res = await api.getMigrationCertificate(targetId);
      if (res?.data) {
        setCertificateData(res.data);
        setFeedback({ type: 'success', text: `Official Completion Certificate generated (SHA-256: ${res.data.certificateChecksumSha256?.slice(0, 12)}...).` });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Certificate generation failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleLogIssue = async (e) => {
    e.preventDefault();
    if (!activeJob) return;
    setLoading(true);
    try {
      const res = await api.logMigrationIssue(activeJob.id, issueForm);
      if (res?.data?.issue) {
        setJobIssues((prev) => [...prev, res.data.issue]);
        setIssueForm({ title: '', description: '', severity: 'MEDIUM' });
        setFeedback({ type: 'info', text: `Migration issue ${res.data.issue.issueId} logged for operational follow-up.` });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to log issue' });
    } finally {
      setLoading(false);
    }
  };

  const handleResolveIssue = async (issueId) => {
    if (!activeJob) return;
    setLoading(true);
    try {
      const res = await api.resolveMigrationIssue(activeJob.id, issueId, {
        status: 'RESOLVED',
        resolutionNotes: 'Verified resolved in GBS operational module'
      });
      if (res?.data?.issue) {
        setJobIssues((prev) => prev.map((it) => (it.issueId === issueId ? res.data.issue : it)));
        setFeedback({ type: 'success', text: `Issue ${issueId} marked RESOLVED.` });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Issue update failed' });
    } finally {
      setLoading(false);
    }
  };

  // 5. Atomic Rollback (Accessible In-App Confirmation)
  const handleRollback = (jobId) => {
    const targetId = jobId || (activeJob && activeJob.id);
    if (!targetId) return;
    setPendingRollbackJobId(targetId);
  };

  const executeConfirmedRollback = async () => {
    const targetId = pendingRollbackJobId;
    if (!targetId) return;
    setPendingRollbackJobId(null);
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.rollbackMigrationJob(targetId, { reason: 'Authorized atomic rollback from GBS Data Migration Centre' });
      if (res && res.success) {
        if (activeJob && activeJob.id === targetId) setActiveJob(res.data.job);
        setFeedback({ type: 'success', text: `Atomic rollback executed! ${res.data.revertedCount} entities reverted in PostgreSQL.` });
        fetchJobs();
        fetchTelemetry();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Rollback failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleViewJobDetails = async (jobId) => {
    setLoading(true);
    try {
      const res = await api.getMigrationJob(jobId);
      if (res && res.data) {
        const job = res.data;
        openDetail({
          detailType: 'VIEW_DETAILS',
          moduleKey: 'MIGRATION',
          recordId: String(job.id || jobId),
          title: `Migration Job Audit Trail — ${job.jobCode}`,
          subtitle: `Target: ${job.targetEntity} • Source: ${job.sourceType} • Stage: ${job.lifecycleStage || job.status}`,
          recordData: job,
          recordsList: Array.isArray(job.records) ? job.records : []
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to fetch job details' });
    } finally {
      setLoading(false);
    }
  };

  const handleApplyTemplate = (tmpl) => {
    setColumnMappings(tmpl.columnMappings || {});
    if (tmpl.transformationRules) setTransformationRules((p) => ({ ...p, ...tmpl.transformationRules }));
    setUploadForm((prev) => ({ ...prev, targetEntity: tmpl.targetEntity, sourceType: tmpl.sourceType }));
    setActiveTab('PIPELINE');
    setFeedback({ type: 'info', text: `Loaded template '${tmpl.name}' into mapping matrix.` });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Hero Header */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-amber-950 via-slate-900 to-slate-950 text-white shadow-2xl border border-amber-500/20">
        <div className="absolute inset-0 opacity-25 mix-blend-overlay">
          <img
            src="/assets/images/migration_data_center_real.jpg"
            alt="GBS Data Migration Centre"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="relative p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
              <Database className="w-3.5 h-3.5 text-amber-400" />
              {t('migration.centreTitle', 'GBS Data Migration Centre')} &bull; 16-Status Continuity Pipeline
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white drop-shadow-sm">
              {t('migration.heading', 'Data Import & Integration Hub')}
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed">
              Institutional data migration &amp; operational continuity platform for Developer &amp; Hospital Administrators: Document Scanner/OCR extraction, 7-category source profiling, least-privilege role mapping, referential integrity, isolated test migration, verified PostgreSQL backup checkpoints, financial reconciliation, phased cutover &amp; atomic rollback.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => { setActiveTab('PIPELINE'); setWizardStep(1); }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 transition-all"
            >
              <UploadCloud className="w-4 h-4" />
              Start New Migration
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SCANNER')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm bg-slate-800/80 hover:bg-slate-700 text-amber-300 border border-amber-500/40 transition-all"
            >
              <ScanLine className="w-4 h-4" />
              Scan Paper / PDF Document
            </button>
            <button
              type="button"
              onClick={() => { fetchTelemetry(); fetchJobs(); }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh Hub
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-xl border flex items-center justify-between transition-all ${
            feedback.type === 'error'
              ? 'bg-red-950/40 border-red-500/30 text-red-200'
              : feedback.type === 'success'
                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-950/40 border-amber-500/30 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {feedback.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
            ) : feedback.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            ) : (
              <Sparkles className="w-5 h-5 text-amber-400 flex-shrink-0" />
            )}
            <span className="text-sm font-medium">{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Atomic Rollback Confirmation Banner */}
      {pendingRollbackJobId && (
        <div role="alert" className="p-4 rounded-xl border border-red-500/60 bg-red-950/60 text-red-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-red-400 flex-shrink-0" />
            <div className="text-sm">
              <strong>Confirm Atomic Rollback:</strong> All database entities created by this migration job will be safely reverted in PostgreSQL.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={executeConfirmedRollback}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold"
            >
              Confirm Rollback
            </button>
            <button
              type="button"
              onClick={() => setPendingRollbackJobId(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-600"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap border-b border-slate-800 space-x-1">
        {[
          { id: 'PIPELINE', label: 'Migration Pipeline', icon: Layers },
          { id: 'SCANNER', label: 'Document Scanner & OCR Extractor', icon: ScanLine },
          { id: 'JOBS', label: 'Job History, Cutover & Certificates', icon: FileText },
          { id: 'TEMPLATES', label: 'Mapping Templates', icon: Settings },
          { id: 'TELEMETRY', label: 'Centre Telemetry & Products', icon: Cpu }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-all ${
                isActive
                  ? 'border-amber-400 text-amber-400 bg-amber-500/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MIGRATION PIPELINE */}
      {activeTab === 'PIPELINE' && (
        <div className="space-y-6">
          {/* Active 16-Status Lifecycle Banner */}
          {activeJob && (
            <div className="p-4 rounded-xl bg-slate-900/90 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400">
                  Active Project: <span className="font-mono text-amber-300 font-bold">{activeJob.jobCode}</span> &bull;{' '}
                  {activeJob.institutionName || uploadForm.institutionName || 'GBS Institution'} &bull;{' '}
                  <span className="text-sky-300">{activeJob.recordCategory || uploadForm.recordCategory}</span>
                </div>
                <div className="text-sm font-semibold text-white mt-0.5">
                  Canonical Lifecycle Stage: <span className="text-amber-400">{activeJob.lifecycleStage || activeJob.status}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(catalogs.canonicalStatuses || []).slice(0, 8).map((st) => (
                  <span
                    key={st}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      activeJob.lifecycleStage === st
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {st.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Stepper Progress */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { num: 1, title: 'Upload & Source', desc: 'Project metadata, category & payload' },
              { num: 2, title: 'Field Mapping & Rules', desc: 'Schema mapping & transforms' },
              { num: 3, title: 'Validation, Sandbox & Backup', desc: 'Profile, roles, integrity, test & approve' },
              { num: 4, title: 'Execution, Reconciliation & Cutover', desc: 'Commit, reconcile, certify & rollback' }
            ].map((step) => {
              const isCurrent = wizardStep === step.num;
              const isDone = wizardStep > step.num;
              return (
                <div
                  key={step.num}
                  className={`p-4 rounded-xl border transition-all ${
                    isCurrent
                      ? 'bg-amber-950/20 border-amber-500/50 shadow-md shadow-amber-500/10'
                      : isDone
                        ? 'bg-slate-900/60 border-emerald-500/40 text-slate-300'
                        : 'bg-slate-900/40 border-slate-800 text-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                        isCurrent ? 'bg-amber-500 text-slate-950' : isDone ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isDone ? <CheckCircle className="w-4 h-4" /> : step.num}
                    </div>
                    <div>
                      <div className={`text-sm font-semibold ${isCurrent ? 'text-amber-300' : isDone ? 'text-slate-200' : 'text-slate-400'}`}>
                        {step.title}
                      </div>
                      <div className="text-xs text-slate-400">{step.desc}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* STEP 1: Project Initiation & Upload Source Data */}
          {wizardStep === 1 && (
            <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <UploadCloud className="w-5 h-5 text-amber-400" />
                    Step 1 &bull; Institutional Project Initiation &amp; Source Ingestion
                  </h2>
                  <p className="text-xs text-slate-400">
                    Connect to existing institution tenant (never auto-creates tenants), archive source SHA-256, and run automatic 7-category Source Data Profiling
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-xs font-semibold text-amber-300 hover:bg-amber-500/20">
                  <UploadCloud className="w-4 h-4" />
                  Select Excel / SQL / CSV / JSON / PDF File
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.json,.sql,.txt,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files && e.target.files[0];
                      if (!file) return;
                      const lowerName = file.name.toLowerCase();
                      const reader = new FileReader();
                      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.pdf')) {
                        reader.onload = (ev) => {
                          setUploadForm((prev) => ({
                            ...prev,
                            sourceType: lowerName.endsWith('.pdf') ? 'SCANNED_DOCUMENT' : 'EXCEL',
                            fileName: file.name,
                            rawData: String(ev.target?.result || '')
                          }));
                        };
                        reader.readAsDataURL(file);
                      } else {
                        reader.onload = (ev) => {
                          const content = String(ev.target?.result || '');
                          let detectedSource = 'CSV';
                          if (lowerName.endsWith('.xls')) detectedSource = 'EXCEL';
                          else if (lowerName.endsWith('.sql') || /INSERT\s+INTO\s+/i.test(content)) detectedSource = 'POSTGRESQL';
                          else if (lowerName.endsWith('.json') || content.trim().startsWith('[') || content.trim().startsWith('{')) detectedSource = 'JSON';
                          setUploadForm((prev) => ({
                            ...prev,
                            sourceType: detectedSource,
                            fileName: file.name,
                            rawData: content
                          }));
                        };
                        reader.readAsText(file);
                      }
                    }}
                  />
                </label>
              </div>

              <form onSubmit={handleInitializeJob} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Institution Name</label>
                    <input
                      type="text"
                      value={uploadForm.institutionName}
                      onChange={(e) => setUploadForm({ ...uploadForm, institutionName: e.target.value })}
                      placeholder="Institution Name"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Legacy Software / System</label>
                    <input
                      type="text"
                      value={uploadForm.legacySystemName}
                      onChange={(e) => setUploadForm({ ...uploadForm, legacySystemName: e.target.value })}
                      placeholder="e.g. OpenMRS, Tally, Excel Ledgers"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Record Continuity Category</label>
                    <select
                      value={uploadForm.recordCategory}
                      onChange={(e) => setUploadForm({ ...uploadForm, recordCategory: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100"
                    >
                      {(catalogs.recordCategories?.length
                        ? catalogs.recordCategories
                        : [
                            { code: 'ACTIVE_OPERATIONAL', label: 'Current Operational Records (Active GBS Modules)' },
                            { code: 'HISTORICAL_RECORD', label: 'Historical Records (Searchable Continuity)' },
                            { code: 'ARCHIVED_DOCUMENT', label: 'Archived Documents (Document Vault & Retention)' }
                          ]
                      ).map((cat) => (
                        <option key={cat.code} value={cat.code}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Target PostgreSQL Entity (Hospital Adapter)</label>
                    <select
                      value={uploadForm.targetEntity}
                      onChange={(e) => setUploadForm({ ...uploadForm, targetEntity: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-slate-100"
                    >
                      {Object.keys(catalogs.targetEntities || {}).length > 0 ? (
                        Object.entries(catalogs.targetEntities).map(([key, spec]) => (
                          <option key={key} value={key}>
                            {spec.label} ({spec.table})
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="PATIENTS">Patients (Patient)</option>
                          <option value="INVENTORY_ITEMS">Pharmacy Items (PharmacyItem)</option>
                          <option value="BILLING_TARIFFS">Billing Tariffs (BillingTariffItem)</option>
                          <option value="STAFF_RECORDS">Staff Registry (HospitalStaff)</option>
                          <option value="CLINICAL_ENCOUNTERS">Visits &amp; Appointments (PatientEncounter)</option>
                          <option value="FINANCIAL_RECORDS">Financial Bills &amp; Payments (PatientBill)</option>
                          <option value="CLINICAL_HISTORIES">Historical Medical Records (PatientMedicalRecord)</option>
                          <option value="ARCHIVED_DOCUMENTS">Archived Documents (HospitalDocument)</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Data Source Connector</label>
                    <select
                      value={uploadForm.sourceType}
                      onChange={(e) => setUploadForm({ ...uploadForm, sourceType: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-slate-100"
                    >
                      {catalogs.supportedSources && catalogs.supportedSources.length > 0 ? (
                        catalogs.supportedSources.map((s) => (
                          <option key={s.code} value={s.code}>
                            {s.name}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="CSV">Comma Separated Values (.csv)</option>
                          <option value="EXCEL">Microsoft Excel (.xlsx)</option>
                          <option value="JSON">JSON / REST API Payload</option>
                          <option value="POSTGRESQL">PostgreSQL Database Dump</option>
                          <option value="SCANNED_DOCUMENT">Scanned Document / OCR</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">Dataset Reference Name</label>
                    <input
                      type="text"
                      value={uploadForm.fileName}
                      onChange={(e) => setUploadForm({ ...uploadForm, fileName: e.target.value })}
                      placeholder="e.g. legacy_patients_2026.csv"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-slate-100"
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-300">Raw Source Data Payload (CSV, JSON, SQL, Scanned Extract or Base64 XLSX)</label>
                    <span className="text-xs text-slate-500">Original source SHA-256 preserved immutably</span>
                  </div>
                  <textarea
                    rows={7}
                    value={uploadForm.rawData}
                    onChange={(e) => setUploadForm({ ...uploadForm, rawData: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-200 leading-relaxed"
                    placeholder="Upload a file above, transfer scanned document data, or paste CSV / JSON / SQL data here..."
                    required
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 disabled:opacity-50"
                  >
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    Initialize Project &amp; Run Source Profiling
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 2: Field Mapping Matrix + Transformation Rules */}
          {wizardStep === 2 && activeJob && (
            <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Settings className="w-5 h-5 text-amber-400" />
                    Step 2 &bull; {t('migration.profilingTitle', 'Source Data Profiling')} &amp; Schema Mapping ({activeJob.targetEntity})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Job: <span className="font-mono text-amber-300">{activeJob.jobCode}</span> &bull; Detected Headers: {detectedHeaders.join(', ')}
                  </p>
                </div>
                <button type="button" onClick={() => setWizardStep(1)} className="text-xs text-slate-400 hover:text-white">
                  &larr; Back to Ingestion
                </button>
              </div>

              {/* 7-Category Source Data Profiling Summary */}
              {profilingReport?.classificationCounts && (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    7-Category Source Data Assessment ({profilingReport.totalRecords} Rows, {profilingReport.totalColumns} Columns)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {Object.entries(profilingReport.classificationCounts).map(([cat, count]) => (
                      <div key={cat} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-center">
                        <div className="text-lg font-bold text-white">{count}</div>
                        <div className="text-[10px] text-slate-400">{cat.replace(/_/g, ' ')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Deterministic Transformation Rules */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap gap-4 text-xs text-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transformationRules.normalizeDates}
                    onChange={(e) => setTransformationRules((p) => ({ ...p, normalizeDates: e.target.checked }))}
                  />
                  <span>Normalize Mixed Dates to ISO (YYYY-MM-DD)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transformationRules.normalizeCurrency}
                    onChange={(e) => setTransformationRules((p) => ({ ...p, normalizeCurrency: e.target.checked }))}
                  />
                  <span>Strip Currency Symbols &amp; Commas Safely</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transformationRules.uppercaseCodes}
                    onChange={(e) => setTransformationRules((p) => ({ ...p, uppercaseCodes: e.target.checked }))}
                  />
                  <span>Uppercase ID / Tariff Codes</span>
                </label>
              </div>

              {/* Mapping Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-300">
                  <thead className="text-xs uppercase bg-slate-950 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">Target GBS Field</th>
                      <th className="py-3 px-4">Required</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Source Column</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {catalogs.targetEntities[activeJob.targetEntity]?.fields?.map((field) => (
                      <tr key={field.key} className="hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-medium text-white">
                          {field.label}
                          <span className="block font-mono text-xs text-amber-400/80">{field.key}</span>
                        </td>
                        <td className="py-3 px-4">
                          {field.required ? (
                            <span className="px-2 py-0.5 rounded text-xs bg-red-950/60 border border-red-500/40 text-red-300 font-semibold">
                              Mandatory
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">Optional</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-400">{field.type}</td>
                        <td className="py-3 px-4">
                          <select
                            value={columnMappings[field.key] || ''}
                            onChange={(e) => setColumnMappings({ ...columnMappings, [field.key]: e.target.value })}
                            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 w-64"
                          >
                            <option value="">-- Do Not Import / Leave Blank --</option>
                            {detectedHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  <div>
                    <div className="text-sm font-semibold text-white">Save Mapping as Reusable Template</div>
                    <div className="text-xs text-slate-400">Reuse column + transformation settings on future batches</div>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Template Name (e.g. Clinic V1 Patients)"
                  value={saveTemplateName}
                  onChange={(e) => setSaveTemplateName(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 w-72"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={handleApplyMapping}
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 disabled:opacity-50"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  Transform, Validate &amp; Detect Duplicates
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Governance Gates — Role Mapping, Integrity, Test Sandbox, Verified Backup & Human Approval */}
          {wizardStep === 3 && activeJob && (
            <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    Step 3 &bull; Validation, Sandbox Test, Backup Checkpoint &amp; Human Approval Gate
                  </h2>
                  <p className="text-xs text-slate-400">
                    Run referential integrity, least-privilege role mapping, isolated test migration &amp; verified backup before production execution
                  </p>
                </div>
                <button type="button" onClick={() => setWizardStep(2)} className="text-xs text-slate-400 hover:text-white">
                  &larr; Adjust Mapping
                </button>
              </div>

              {validationSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="text-xs text-slate-400">Total Scanned</div>
                    <div className="text-2xl font-bold text-white">{validationSummary.total}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
                    <div className="text-xs text-emerald-400">Valid &amp; Clean</div>
                    <div className="text-2xl font-bold text-emerald-300">{validationSummary.valid}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-amber-950/20 border border-amber-500/30">
                    <div className="text-xs text-amber-400">Duplicates Blocked</div>
                    <div className="text-2xl font-bold text-amber-300">{validationSummary.duplicate}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/30">
                    <div className="text-xs text-red-400">Invalid / Orphaned</div>
                    <div className="text-2xl font-bold text-red-300">{validationSummary.invalid}</div>
                  </div>
                </div>
              )}

              {/* Pre-Execution Verification Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRunIntegrityCheck}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 hover:border-amber-400 text-left space-y-1"
                >
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> Referential Integrity Check
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {integrityReport
                      ? (integrityReport.passed ? `Passed (${integrityReport.validRelationships} valid)` : `Orphans: ${integrityReport.orphanedRecords}`)
                      : 'Check PK/FK, orphans & tenant isolation'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRunRoleMapping}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 hover:border-amber-400 text-left space-y-1"
                >
                  <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                    <Settings className="w-4 h-4" /> {t('migration.roleMap', 'Role & Permission Mapping')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {roleMappingReport ? `Mapped ${roleMappingReport.evaluatedCount} role(s)` : 'Evaluate least-privilege GBS role map'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRunTestSandbox}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 hover:border-emerald-400 text-left space-y-1"
                >
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Eye className="w-4 h-4" /> {t('migration.testMig', 'Isolated Test Migration')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {testMigrationReport ? `Tested ${testMigrationReport.testedRecordsCount} sample rows (0 prod writes)` : 'Dry-run sample preview in sandbox'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleCreateBackupCheckpoint}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-700 hover:border-emerald-400 text-left space-y-1"
                >
                  <div className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4" /> {t('migration.backupCp', 'Verified Backup Checkpoint')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {backupSnapshot?.verified ? `Verified (${backupSnapshot.totalRecordsBackedUp} rows)` : 'Snapshot & verify PostgreSQL restore point'}
                  </div>
                </button>
              </div>

              {/* Isolated Sandbox Preview or Sample Records */}
              <div>
                <h3 className="text-sm font-semibold text-slate-200 mb-3">
                  {testMigrationReport ? 'Isolated Test Migration Dashboard Preview' : 'Pre-Import Sample Records (First 10)'}
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead className="bg-slate-950 text-slate-400 uppercase">
                      <tr>
                        <th className="py-2.5 px-3">Row</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Mapped Values</th>
                        <th className="py-2.5 px-3">Remarks / Relationship</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {sampleItems.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-800/40 font-mono">
                          <td className="py-2.5 px-3 text-slate-400">#{item.rowNumber}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-sans font-semibold ${
                                item.status === 'VALID'
                                  ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                                  : item.status === 'DUPLICATE'
                                    ? 'bg-amber-950/60 border border-amber-500/40 text-amber-300'
                                    : 'bg-red-950/60 border border-red-500/40 text-red-300'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">{item.mappedData ? `${JSON.stringify(item.mappedData).slice(0, 110)}...` : '-'}</td>
                          <td className="py-2.5 px-3 font-sans text-xs">
                            {item.errorMessage ? (
                              <span className="text-amber-400">{item.errorMessage}</span>
                            ) : (
                              <span className="text-emerald-400">Validated &amp; ready for commit</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-white">Duplicate Resolution Policy</div>
                  <div className="text-xs text-slate-400">Action when an existing record is encountered in PostgreSQL</div>
                </div>
                <select
                  value={duplicateStrategy}
                  onChange={(e) => setDuplicateStrategy(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100"
                >
                  <option value="SKIP">SKIP - Omit duplicate rows safely</option>
                  <option value="ERROR">FAIL - Abort on duplicate detection</option>
                </select>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-800">
                <div className="text-xs text-slate-400">
                  Job Status: <span className="font-semibold text-amber-400">{activeJob.status}</span>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  {activeJob.status !== 'APPROVED' ? (
                    <button
                      type="button"
                      onClick={handleApproveJob}
                      disabled={loading}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium text-sm bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
                    >
                      <CheckCircle className="w-4 h-4" />
                      Human Sign-Off Approval
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5 bg-emerald-950/40 px-3 py-1.5 rounded-lg border border-emerald-500/30">
                      <CheckCircle className="w-4 h-4" />
                      Approved by {activeJob.approvedBy || 'Admin'}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={handleExecuteImport}
                    disabled={loading || activeJob.status !== 'APPROVED'}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-sm bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 disabled:opacity-40"
                  >
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                    Execute Production Import
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Execution, Financial Reconciliation, Cutover Acceptance, Issues, Certificate & Rollback */}
          {wizardStep === 4 && activeJob && (
            <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <CheckCircle className="w-6 h-6 text-emerald-400" />
                    Step 4 &bull; Production Execution, Reconciliation, Cutover &amp; Official Certification
                  </h2>
                  <p className="text-xs text-slate-300">
                    Job <span className="font-mono text-amber-300">{activeJob.jobCode}</span> &bull; Imported:{' '}
                    <strong className="text-emerald-400">{activeJob.importedRecords}</strong> &bull; Failed:{' '}
                    <strong>{activeJob.failedRecords}</strong> &bull; Stage:{' '}
                    <strong className="text-amber-300">{activeJob.lifecycleStage || activeJob.status}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleReconcile(activeJob.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {t('migration.reconcileBtn', 'Financial Reconciliation')}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleLoadCertificate(activeJob.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950"
                  >
                    <Award className="w-4 h-4" />
                    {t('migration.certBtn', 'Completion Certificate')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRollback(activeJob.id)}
                    disabled={loading || activeJob.status === 'ROLLED_BACK'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-red-950/80 hover:bg-red-900 border border-red-500/50 text-red-200 disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Atomic Rollback
                  </button>
                </div>
              </div>

              {/* Reconciliation Summary */}
              {reconciliationReport && (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <strong className="text-sm text-amber-300">Final Reconciliation Summary</strong>
                    <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${reconciliationReport.passed ? 'bg-emerald-950 text-emerald-300' : 'bg-red-950 text-red-300'}`}>
                      {reconciliationReport.passed ? 'PASSED' : `${reconciliationReport.criticalDiscrepancies} DISCREPANCY(IES)`}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 flex flex-wrap gap-4">
                    <span>Source Rows: <strong>{reconciliationReport.counts?.totalSource}</strong></span>
                    <span>Imported: <strong>{reconciliationReport.counts?.importedCount}</strong></span>
                    <span>Verified PostgreSQL Rows: <strong>{reconciliationReport.counts?.verifiedDestinationCount}</strong></span>
                    {reconciliationReport.financialReconciliation && (
                      <span>
                        Financial Gross Verified: <strong>{reconciliationReport.financialReconciliation.verifiedDestinationGross}</strong> (Variance: {reconciliationReport.financialReconciliation.grossVariance})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Institutional Cutover & Sign-Off */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {t('migration.cutoverTitle', 'Institutional Cutover')} &amp; Continuity Activation
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">Accepting Institutional Rep</label>
                    <input
                      type="text"
                      value={cutoverForm.acceptedBy}
                      onChange={(e) => setCutoverForm((p) => ({ ...p, acceptedBy: e.target.value }))}
                      placeholder="Full Name of Hospital Admin"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Delta Records Synced</label>
                    <input
                      type="number"
                      min={0}
                      value={cutoverForm.deltaRecordsSynced}
                      onChange={(e) => setCutoverForm((p) => ({ ...p, deltaRecordsSynced: Number(e.target.value || 0) }))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100"
                    />
                  </div>
                  <div className="flex flex-col justify-end gap-1.5">
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cutoverForm.legacySystemReadOnlyConfirmed}
                        onChange={(e) => setCutoverForm((p) => ({ ...p, legacySystemReadOnlyConfirmed: e.target.checked }))}
                      />
                      <span>Confirm Legacy System Placed Read-Only</span>
                    </label>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={loading || Boolean(cutoverState?.cutoverCompleted)}
                    onClick={handleCutover}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
                  >
                    {cutoverState?.cutoverCompleted ? `Cutover Signed Off by ${cutoverState.acceptedBy}` : 'Finalize Institutional Cutover'}
                  </button>
                </div>
              </div>

              {/* Official 18-Item Completion Certificate */}
              {certificateData && (
                <div className="p-5 rounded-xl bg-slate-950 border border-amber-500/40 space-y-3 text-xs">
                  <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                    <strong className="text-sm text-amber-300">Official GBS Migration Completion Certificate</strong>
                    <span className="font-mono text-emerald-300">{certificateData.finalMigrationStatus}</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-slate-300">
                    <div>Institution: <strong>{certificateData.institutionName}</strong></div>
                    <div>GBS Product: <strong>{certificateData.gbsProduct}</strong></div>
                    <div>Reference: <strong className="font-mono">{certificateData.migrationReferenceNumber}</strong></div>
                    <div>Migrated Records: <strong>{certificateData.successfullyMigratedRecords} / {certificateData.sourceRecordCounts}</strong></div>
                    <div>Reconciliation: <strong>{certificateData.reconciliationResults?.passed ? 'PASSED' : 'PENDING'}</strong></div>
                    <div>Historical Mode: <strong>{certificateData.historicalRecordsStatus}</strong></div>
                  </div>
                  <div className="font-mono text-[11px] text-amber-400">
                    SHA-256 Certificate Seal: {certificateData.certificateChecksumSha256}
                  </div>
                </div>
              )}

              {/* Post-Migration Issue Tracker */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Bug className="w-4 h-4 text-amber-400" />
                  Post-Migration Support &amp; Issue Tracker ({jobIssues.length})
                </div>
                <form onSubmit={handleLogIssue} className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                  <input
                    required
                    type="text"
                    value={issueForm.title}
                    onChange={(e) => setIssueForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Issue summary..."
                    className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100"
                  />
                  <input
                    required
                    type="text"
                    value={issueForm.description}
                    onChange={(e) => setIssueForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Operational details..."
                    className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-100 md:col-span-2"
                  />
                  <button type="submit" disabled={loading} className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold">
                    Log Issue
                  </button>
                </form>
                {jobIssues.length > 0 && (
                  <div className="space-y-1.5">
                    {jobIssues.map((iss) => (
                      <div key={iss.issueId} className="p-2 rounded-lg bg-slate-900 flex justify-between items-center text-xs gap-2">
                        <span>
                          <strong className="font-mono text-amber-300">{iss.issueId}</strong> &bull; {iss.title} ({iss.status})
                        </span>
                        {iss.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => handleResolveIssue(iss.issueId)}
                            className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOCUMENT SCANNER & FORMAT-AWARE OCR EXTRACTOR */}
      {activeTab === 'SCANNER' && (
        <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
          <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <ScanLine className="w-5 h-5 text-amber-400" />
                {t('migration.scannerTitle', 'Document Scanner & OCR Extractor')}
              </h2>
              <p className="text-xs text-slate-400">
                Scan paper documents with your camera or upload PDFs/images/OCR text. Extracts fields strictly matching document layout for human review before migration.
              </p>
            </div>
            <div className="flex gap-2">
              {!scannerCameraActive ? (
                <button
                  type="button"
                  onClick={handleStartScannerCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  <Camera className="w-4 h-4" /> Scan Using Camera
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleCaptureScannedPage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold"
                  >
                    <Camera className="w-4 h-4" /> Capture Page
                  </button>
                  <button
                    type="button"
                    onClick={stopScannerCamera}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs"
                  >
                    Stop Cam
                  </button>
                </>
              )}
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 border border-amber-500/40 text-xs text-amber-300 font-semibold">
                <UploadCloud className="w-4 h-4" /> Upload PDF / Image / Text
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                      const val = String(ev.target?.result || '');
                      setScanForm((p) => ({
                        ...p,
                        fileName: file.name,
                        fileDataUrl: val.startsWith('data:') ? val : '',
                        documentText: val.startsWith('data:') ? p.documentText : val
                      }));
                    };
                    if (file.name.toLowerCase().endsWith('.txt')) reader.readAsText(file);
                    else reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>
          </div>

          {scannerCameraActive && (
            <div className="rounded-xl overflow-hidden bg-black border border-amber-500/40 flex justify-center">
              <video ref={videoRef} autoPlay playsInline muted className="max-h-72 object-contain" />
            </div>
          )}

          <form onSubmit={handleScanAndExtract} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Document Name / Reference</label>
                <input
                  type="text"
                  value={scanForm.fileName}
                  onChange={(e) => setScanForm((p) => ({ ...p, fileName: e.target.value }))}
                  placeholder="e.g. ward_register_page1.pdf"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Layout Pattern Detection</label>
                <select
                  value={scanForm.preferredFormat}
                  onChange={(e) => setScanForm((p) => ({ ...p, preferredFormat: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
                >
                  <option value="AUTO">Auto-Detect Format (Forms, Ledgers, Pipes, PDF)</option>
                  <option value="KEY_VALUE_FORMS">Key-Value Scanned Forms</option>
                  <option value="TABULAR_LEDGER">Tabular / Columnar Ledger</option>
                  <option value="PIPE_DELIMITED">Pipe-Delimited Register</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Target Destination Entity</label>
                <select
                  value={scanForm.targetEntity}
                  onChange={(e) => setScanForm((p) => ({ ...p, targetEntity: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100"
                >
                  {Object.entries(catalogs.targetEntities || {}).map(([key, spec]) => (
                    <option key={key} value={key}>
                      {spec.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Scanned / OCR Text Layer (Paired automatically with captured image or uploaded PDF)
              </label>
              <textarea
                rows={6}
                value={scanForm.documentText}
                onChange={(e) => setScanForm((p) => ({ ...p, documentText: e.target.value }))}
                placeholder="Paste OCR text or key-value scanned register rows (e.g. Patient_ID: P001&#10;First_Name: Ama&#10;Last_Name: Osei)..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-slate-200"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold"
              >
                <ScanLine className="w-4 h-4" /> Extract Structured Information
              </button>
            </div>
          </form>

          {scanResult && (
            <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-3 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong className="text-emerald-300">
                    Format Detected: {scanResult.detectedFormat} &bull; {scanResult.records?.length || 0} record(s) extracted
                  </strong>
                  <div className="font-mono text-slate-400 mt-0.5">
                    Archive SHA-256: {scanResult.sourceChecksumSha256}
                  </div>
                </div>
                {scanResult.records?.length > 0 && (
                  <button
                    type="button"
                    onClick={handleTransferScannedToPipeline}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                  >
                    Send {scanResult.records.length} Extracted Record(s) to Pipeline &rarr;
                  </button>
                )}
              </div>
              {scanResult.records?.length > 0 && (
                <pre className="bg-slate-900 p-3 rounded-lg overflow-x-auto text-[11px] text-slate-200 max-h-56">
                  {JSON.stringify(scanResult.records.slice(0, 5), null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: JOB HISTORY & AUDIT */}
      {activeTab === 'JOBS' && (
        <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                Migration Jobs Ledger, Reconciliation &amp; Rollback Controls
              </h2>
              <p className="text-xs text-slate-400">Open any job into Step 4 for reconciliation, cutover sign-off, certificate export, or safe resume</p>
            </div>
            <button
              type="button"
              onClick={fetchJobs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Jobs
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="text-xs uppercase bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Job Code</th>
                  <th className="py-3 px-4">Target Entity</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Imported / Total</th>
                  <th className="py-3 px-4">Lifecycle Stage</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {jobs.length > 0 ? (
                  jobs.map((job) => (
                    <tr key={job.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono font-medium text-amber-300">{job.jobCode}</td>
                      <td className="py-3 px-4 font-semibold text-white">{job.targetEntity}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-400">{job.sourceType}</td>
                      <td className="py-3 px-4 text-emerald-400 font-semibold">
                        {job.importedRecords} / {job.totalRecords}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-amber-300">
                          {job.lifecycleStage || job.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await hydrateJobState(job.id);
                            setActiveTab('PIPELINE');
                            setWizardStep(job.status === 'COMPLETED' || job.status === 'FAILED' ? 4 : 3);
                          }}
                          className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-xs text-amber-300"
                        >
                          Manage Lifecycle
                        </button>
                        <button
                          type="button"
                          onClick={() => handleViewJobDetails(job.id)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                        >
                          Details
                        </button>
                        {(job.status === 'FAILED' || job.status === 'PROCESSING') && (
                          <button
                            type="button"
                            onClick={() => handleResumeJob(job.id)}
                            className="px-2.5 py-1 rounded bg-sky-700 hover:bg-sky-600 text-xs text-white"
                          >
                            Safe Resume
                          </button>
                        )}
                        {job.status === 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => handleRollback(job.id)}
                            className="px-2.5 py-1 rounded bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-xs text-red-300"
                          >
                            Rollback
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                      No migration jobs found in PostgreSQL database.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MAPPING TEMPLATES */}
      {activeTab === 'TEMPLATES' && (
        <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-amber-400" />
                Reusable Field Mapping Templates
              </h2>
              <p className="text-xs text-slate-400">Standardized mapping &amp; normalization templates for recurring institutional transfers</p>
            </div>
            <button
              type="button"
              onClick={fetchTemplates}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {templates.length > 0 ? (
              templates.map((tmpl) => (
                <div key={tmpl.id} className="p-5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {tmpl.targetEntity}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">{tmpl.sourceType}</span>
                    </div>
                    <h3 className="text-base font-bold text-white">{tmpl.name}</h3>
                    <div className="text-xs text-slate-400">
                      Mapped Fields: <span className="text-slate-200 font-mono">{Object.keys(tmpl.columnMappings || {}).length} rules</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openDetail({
                          detailType: 'VIEW_DETAILS',
                          moduleKey: 'MIGRATION',
                          recordId: String(tmpl.id),
                          title: `Mapping Template: ${tmpl.name}`,
                          recordData: tmpl
                        })
                      }
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-700"
                    >
                      <Eye className="w-3.5 h-3.5" /> Details
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyTemplate(tmpl)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200"
                    >
                      Load into Pipeline <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-full py-12 text-center text-slate-500 text-sm">
                No saved mapping templates yet. Save one during Step 2 of the pipeline.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: CENTRE TELEMETRY & REGISTERED GBS PRODUCT ADAPTERS */}
      {activeTab === 'TELEMETRY' && (
        <div className="space-y-6">
          {telemetry && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <div
                onClick={() => openDetail({ detailType: 'VIEW_RECORDS', moduleKey: 'MIGRATION', recordId: 'all-jobs', title: 'All Data Migration Jobs', recordData: jobs })}
                className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-400 mb-1">Total Migration Jobs</div>
                <div className="text-3xl font-extrabold text-white">{telemetry.totalJobs}</div>
                <div className="text-xs text-emerald-400 mt-2">{telemetry.completedJobs} Completed</div>
              </div>
              <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl">
                <div className="text-xs font-semibold text-slate-400 mb-1">Total Records Processed</div>
                <div className="text-3xl font-extrabold text-amber-400">{telemetry.totalRecordsProcessed}</div>
                <div className="text-xs text-slate-400 mt-2">{telemetry.totalRecordsImported} Written to Database</div>
              </div>
              <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl">
                <div className="text-xs font-semibold text-slate-400 mb-1">Overall Success Rate</div>
                <div className="text-3xl font-extrabold text-emerald-400">{telemetry.overallSuccessRate}%</div>
                <div className="text-xs text-slate-400 mt-2">{telemetry.totalRecordsFailed} Invalid / Filtered</div>
              </div>
              <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl">
                <div className="text-xs font-semibold text-slate-400 mb-1">Atomic Rollbacks</div>
                <div className="text-3xl font-extrabold text-red-400">{telemetry.rolledBackJobs}</div>
                <div className="text-xs text-slate-400 mt-2">{telemetry.totalDuplicatesDetected} Duplicates Blocked</div>
              </div>
            </div>
          )}

          {/* Central GBS Product Adapters Registry (Folder 4 Pages 14-15, 32-33) */}
          <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <Database className="w-4 h-4" />
              GBS Central Data Migration Centre — Registered Product Adapters ({catalogs.gbsProducts?.length || 0})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(catalogs.gbsProducts || []).map((prod) => (
                <div key={prod.code} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <strong className="text-xs text-white">{prod.name}</strong>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${prod.status === 'ACTIVE_ADAPTER' ? 'bg-emerald-950 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                      {prod.status === 'ACTIVE_ADAPTER' ? 'ACTIVE' : 'ADAPTER SPEC'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Domains: {(prod.domains || []).join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
