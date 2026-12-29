/**
 * GBS Hospital Management System — Complete 16-Role Presentational Walkthrough & AI Voice Knowledge Base
 * Used by RolePresentationVoiceAssistant in both Live Production and Supervised Demo Training Modes.
 * Every image path matches a verified real-life photographic asset in Frontend/public/assets/images/.
 * LOCATION: Frontend/src/data/roleWalkthroughs.js
 */

export const ROLE_WALKTHROUGHS = [
  {
    roleId: 'ADMINISTRATOR',
    title: 'Hospital Administrator',
    department: 'Hospital Administration & Governance',
    heroImage: '/assets/images/hospital_admin_office_real.jpg',
    portraitImage: '/assets/images/portrait_admin.jpg',
    targetModule: 'EXECUTIVE_BI',
    overviewSpeech:
      'Welcome to the Hospital Administrator workspace. You oversee hospital staff approvals, facility branding, department performance, billing governance, and operational compliance across the entire hospital.',
    steps: [
      {
        stepTitle: '1. Review & Approve Hospital Staff Accounts',
        moduleKey: 'EXECUTIVE_BI',
        actionPath: 'Header → Registered Users Dropdown → Select Staff Role → Approve',
        narration:
          'Open the Registered Users dropdown in the top header to inspect live database counts for every department. Click any staff role to review pending registrations and approve qualified doctors, nurses, pharmacists, and operational staff.',
        checklist: [
          'Verify applicant name, email, and requested department role',
          'Approve hospital staff accounts (institutional Admins are approved by the GBS Platform)',
          'Generate Official Hospital Registration ID Cards for accepted staff'
        ]
      },
      {
        stepTitle: '2. Configure Hospital Name, Motto, Country & Language',
        moduleKey: 'EXECUTIVE_BI',
        actionPath: 'Header → Hospital Branding & International Country / Language Controls',
        narration:
          'Set your official hospital display name, motto, country currency profile, and default interface language from the top header. Changes persist permanently in PostgreSQL and appear on printed receipts and Membership ID Cards.',
        checklist: [
          'Update hospital branding and motto without changing the core system identity',
          'Select your country from 50 international profiles and save as hospital default',
          'Switch between 10 international languages including Arabic right-to-left layout'
        ]
      },
      {
        stepTitle: '3. Monitor Executive KPIs, Subscriptions & Quality Audits',
        moduleKey: 'QUALITY',
        actionPath: 'Executive BI & Admin + Safety & Quality + Billing & Payments',
        narration:
          'Track daily outpatient volume, ward bed occupancy, surgical throughput, revenue collections, and clinical safety alerts in real time. Manage hospital subscription renewals and review quality assurance audits.',
        checklist: [
          'Review live hospital occupancy and financial summaries in Executive BI',
          'Audit clinical incident logs and infection control metrics in Safety & Quality',
          'Coordinate staff meetings and document archives in Operations Hub'
        ]
      },
      {
        stepTitle: '4. Coordinate Teams via Voice & Multi-Camera Video Calls',
        moduleKey: 'OPERATIONS_HUB',
        actionPath: 'Header → Voice & Video Calls / Operations Hub → Online Meetings',
        narration:
          'Launch instant 1-on-1 voice or video calls with any active department lead, or start multi-camera clinical leadership conferences directly inside the browser with zero third-party installs.',
        checklist: [
          'Use Voice & Video Calls in the header to ring any active hospital team member',
          'Schedule multi-department board meetings in Operations Hub',
          'Confirm every administrative action is recorded in the immutable audit trail'
        ]
      }
    ],
    quickQuestions: [
      'How do I approve new hospital staff accounts?',
      'How do I change the hospital name and default country?',
      'How do I print an Official Hospital Membership ID Card?'
    ]
  },
  {
    roleId: 'HOSPITAL_DIRECTOR',
    title: 'Hospital Director',
    department: 'Medical Director Boardroom & Executive BI',
    heroImage: '/assets/images/hospital_director_boardroom_real.jpg',
    portraitImage: '/assets/images/portrait_director.jpg',
    targetModule: 'EXECUTIVE_BI',
    overviewSpeech:
      'Welcome to the Hospital Director workspace. You lead executive clinical strategy, multi-department oversight, quality accreditation, and hospital-wide financial and clinical performance.',
    steps: [
      {
        stepTitle: '1. Executive Hospital Performance & Live Census',
        moduleKey: 'EXECUTIVE_BI',
        actionPath: 'Executive BI & Admin → Live Hospital KPIs',
        narration:
          'Start every morning in Executive BI to inspect live outpatient visits, inpatient bed occupancy, operating theatre utilization, and real-time revenue performance sourced directly from PostgreSQL.',
        checklist: [
          'Review daily OPD volume, active admissions, and discharge clearance rates',
          'Identify ward bottlenecks and emergency surge capacity immediately',
          'Drill into full-page executive reports with one click'
        ]
      },
      {
        stepTitle: '2. Clinical Safety Guardrails & AI Governance',
        moduleKey: 'AI_SAFETY',
        actionPath: 'AI & Safety Guardrails + Safety & Quality',
        narration:
          'Ensure clinical safety rules remain active 24/7. Review any AI clinical advisory recommendations and verify that all four human clinician approval gates are strictly followed.',
        checklist: [
          'Inspect critical safety alerts and clinical override logs',
          'Verify AI diagnostic assistance remains strictly human-approved',
          'Monitor quality compliance indicators across every clinical unit'
        ]
      },
      {
        stepTitle: '3. Departmental Supervision & Telemedicine Command',
        moduleKey: 'TELEMEDICINE',
        actionPath: 'All Tabs & Menu → Any Department Dashboard',
        narration:
          'Use All Tabs & Menu to inspect any of the 25 hospital workspaces, hold multi-camera medical board meetings, and review staff credentials and hospital readiness.',
        checklist: [
          'Open All Tabs & Menu for instant access to all 25 hospital departments',
          'Verify doctor and specialist regulatory licenses in HR & Shifts',
          'Review NHIA claims turnaround and procurement supply resilience'
        ]
      }
    ],
    quickQuestions: [
      'Where do I view overall hospital bed occupancy and visits?',
      'How are AI clinical recommendations governed?',
      'How do I start a multi-camera medical board conference?'
    ]
  },
  {
    roleId: 'DOCTOR',
    title: 'Medical Doctor',
    department: 'General Medicine & Outpatient/Inpatient Care',
    heroImage: '/assets/images/doctor_consultation_real.jpg',
    portraitImage: '/assets/images/portrait_doctor.jpg',
    targetModule: 'CLINICAL',
    overviewSpeech:
      'Welcome to the Medical Doctor workspace. You examine triaged patients, record SOAP clinical notes and ICD-10 diagnoses, issue electronic prescriptions, and order lab or radiology investigations.',
    steps: [
      {
        stepTitle: '1. Call Next Triaged Patient from OPD Queue',
        moduleKey: 'CLINICAL',
        actionPath: 'Doctor & Nurse Care → Outpatient Queue → Call Patient',
        narration:
          'Review patients checked in by Reception and triaged by Nursing. Vital signs, blood pressure, temperature, and triage priority appear immediately so urgent cases are seen first.',
        checklist: [
          'Inspect nurse-recorded vital signs and chief complaint',
          'Click Call-In to open the patient consultation encounter',
          'Check allergy alerts and past medical history automatically'
        ]
      },
      {
        stepTitle: '2. Record SOAP Notes & ICD-10 Diagnosis',
        moduleKey: 'CLINICAL',
        actionPath: 'Doctor & Nurse Care → Consultation → SOAP & Diagnosis',
        narration:
          'Document subjective symptoms, objective exam findings, clinical assessment, and care plan. Attach standardized ICD-10 diagnosis codes to build a permanent electronic health record.',
        checklist: [
          'Enter Subjective, Objective, Assessment, and Plan clinical notes',
          'Assign primary and secondary ICD-10 diagnosis codes',
          'Use AI Clinical Advisory strictly as a human-reviewed decision aid'
        ]
      },
      {
        stepTitle: '3. Send Prescriptions, Lab Tests & Imaging Orders',
        moduleKey: 'PHARMACY',
        actionPath: 'Consultation → E-Prescription / Lab Order / Radiology Order',
        narration:
          'Submit electronic prescriptions directly to the Pharmacy queue, request pathology tests from the Laboratory, or order X-Ray, CT, or MRI studies from Radiology without paper slips.',
        checklist: [
          'Prescribe medication dose, frequency, and duration to Pharmacy',
          'Order STAT or routine lab investigations directly to Laboratory',
          'Admit patients requiring overnight care to Wards & Free Beds'
        ]
      },
      {
        stepTitle: '4. Conduct Telemedicine Video Consultations',
        moduleKey: 'TELEMEDICINE',
        actionPath: 'Video Visits & Maps → Start Live Camera Consultation',
        narration:
          'Connect face-to-face with remote patients or consult fellow specialists using built-in live multi-camera WebRTC video rooms right inside your browser.',
        checklist: [
          'Launch live browser camera & audio telemedicine sessions',
          'Review diagnostic results live while speaking with the patient',
          'Complete encounter summary for automatic billing and discharge'
        ]
      }
    ],
    quickQuestions: [
      'How do I write a prescription and send it to Pharmacy?',
      'Where do I see nurse vital signs before examining a patient?',
      'How do I order a laboratory test or X-ray scan?'
    ]
  },
  {
    roleId: 'SURGEON',
    title: 'Surgeon',
    department: 'Surgery, Operating Theatre & PACU',
    heroImage: '/assets/images/operating_theatre_real.jpg',
    portraitImage: '/assets/images/portrait_surgeon.jpg',
    targetModule: 'SURGERY',
    overviewSpeech:
      'Welcome to the Surgeon workspace. You schedule elective and emergency operations, complete WHO surgical safety checklists, record operative notes, and monitor post-anesthesia recovery.',
    steps: [
      {
        stepTitle: '1. Book Operating Theatre & Surgical Team',
        moduleKey: 'SURGERY',
        actionPath: 'Surgery & Operating Rooms → Schedule Surgical Case',
        narration:
          'Select the patient encounter, assign an available operating theatre suite, specify procedure type and urgency, and assign the lead surgeon, anesthetist, and scrub nurse.',
        checklist: [
          'Verify patient consent, fasting status, and blood bank cross-match',
          'Assign operating theatre suite and surgical team roster',
          'Flag emergency trauma cases for priority theatre allocation'
        ]
      },
      {
        stepTitle: '2. Complete WHO Surgical Safety Checklist',
        moduleKey: 'SURGERY',
        actionPath: 'Surgical Case → Sign-In / Time-Out / Sign-Out Checklist',
        narration:
          'Verify patient identity, surgical site marking, anesthesia safety, antibiotic prophylaxis, and instrument counts across Sign-In, Time-Out, and Sign-Out phases.',
        checklist: [
          'Confirm Sign-In checks before anesthesia induction',
          'Execute Time-Out pause with full theatre team before incision',
          'Record accurate sponge and instrument counts at Sign-Out'
        ]
      },
      {
        stepTitle: '3. Document Operative Report & PACU Transfer',
        moduleKey: 'ICU',
        actionPath: 'Operative Notes → PACU / ICU Handover',
        narration:
          'File the structured operative findings, estimated blood loss, and post-operative orders, then transfer the patient cleanly to PACU, Inpatient Ward, or ICU live monitoring.',
        checklist: [
          'Save complete operative procedure report and specimens sent to Lab',
          'Order post-op analgesics and antibiotics directly to Pharmacy',
          'Hand over critical surgical cases to ICU & Live Vitals'
        ]
      }
    ],
    quickQuestions: [
      'How do I schedule an operating theatre case?',
      'Where do I submit the WHO surgical safety checklist?',
      'How do I check blood bank availability before surgery?'
    ]
  },
  {
    roleId: 'DENTIST',
    title: 'Dentist',
    department: 'Dental Clinic & Oral Surgery',
    heroImage: '/assets/images/dental_clinic_real.jpg',
    portraitImage: '/assets/images/portrait_dentist.jpg',
    targetModule: 'DENTAL',
    overviewSpeech:
      'Welcome to the Dental Clinic workspace. You perform oral examinations, chart tooth-by-tooth findings, document restorations and extractions, and issue dental prescriptions.',
    steps: [
      {
        stepTitle: '1. Review Dental Queue & Patient Medical Alerts',
        moduleKey: 'DENTAL',
        actionPath: 'Dental Clinic → Active Dental Visits',
        narration:
          'Open the Dental Clinic workspace to review checked-in patients, medical allergies, bleeding risks, and prior oral health history before beginning examination.',
        checklist: [
          'Check medical alerts such as anticoagulant therapy or penicillin allergy',
          'Review previous dental visits and X-ray findings'
        ]
      },
      {
        stepTitle: '2. Chart Oral Exam, Tooth Numbering & Treatment Plan',
        moduleKey: 'DENTAL',
        actionPath: 'Dental Clinic → New Dental Examination & Procedure',
        narration:
          'Record tooth-specific diagnoses, periodontal findings, scaling, fillings, root canals, or extractions, and schedule follow-up appointments seamlessly.',
        checklist: [
          'Log tooth numbers, procedure codes, and anesthesia used',
          'Save clinical notes directly to the patient longitudinal record',
          'Send dental prescriptions to Pharmacy and procedure charges to Billing'
        ]
      }
    ],
    quickQuestions: [
      'How do I record a dental procedure and tooth chart?',
      'How do dental treatments connect to patient billing?'
    ]
  },
  {
    roleId: 'EYE_DOCTOR',
    title: 'Eye Doctor (Ophthalmologist)',
    department: 'Ophthalmology & Eye Clinic',
    heroImage: '/assets/images/ophthalmology_eye_clinic_real.jpg',
    portraitImage: '/assets/images/portrait_eye_doctor.jpg',
    targetModule: 'EYE_CLINIC',
    overviewSpeech:
      'Welcome to the Eye Clinic workspace. You record visual acuity, intraocular pressure, slit-lamp findings, optical prescriptions, and ophthalmic surgical plans.',
    steps: [
      {
        stepTitle: '1. Record Visual Acuity & Intraocular Pressure',
        moduleKey: 'EYE_CLINIC',
        actionPath: 'Eye Clinic → New Eye Examination',
        narration:
          'Enter right-eye and left-eye Snellen visual acuity, intraocular pressure readings for glaucoma screening, and refraction measurements in structured clinical fields.',
        checklist: [
          'Document OD (right) and OS (left) visual acuity and IOP readings',
          'Record slit-lamp anterior segment and fundus findings'
        ]
      },
      {
        stepTitle: '2. Issue Optical Prescription & Treatment Plan',
        moduleKey: 'EYE_CLINIC',
        actionPath: 'Eye Clinic → Refraction Prescription & Follow-Up',
        narration:
          'Save sphere, cylinder, and axis optical lens prescriptions, prescribe ophthalmic drops to Pharmacy, or refer cataract cases directly to Surgery.',
        checklist: [
          'Finalize eyeglass or contact lens prescription',
          'Order eye drops via Pharmacy and schedule follow-up review'
        ]
      }
    ],
    quickQuestions: [
      'How do I record an eye exam and visual acuity?',
      'How do I refer a cataract patient to Surgery?'
    ]
  },
  {
    roleId: 'RADIOLOGIST',
    title: 'Radiologist',
    department: 'Radiology, PACS & Diagnostic Imaging',
    heroImage: '/assets/images/radiology_pacs_mri_real.jpg',
    portraitImage: '/assets/images/portrait_radiologist.jpg',
    targetModule: 'RADIOLOGY',
    overviewSpeech:
      'Welcome to the Radiology and PACS workspace. You manage imaging modality worklists, log DICOM study acquisitions, and sign off critical and routine diagnostic imaging reports.',
    steps: [
      {
        stepTitle: '1. Manage Modality Worklist (X-Ray, CT, MRI, Ultrasound)',
        moduleKey: 'RADIOLOGY',
        actionPath: 'Radiology & PACS → Pending Imaging Orders',
        narration:
          'View incoming imaging requests ordered by doctors and emergency teams, prioritized by STAT emergency status and modality type.',
        checklist: [
          'Verify clinical indication and contrast allergy screening',
          'Start image acquisition and assign accession number'
        ]
      },
      {
        stepTitle: '2. Acquire Study & Publish Diagnostic Report',
        moduleKey: 'RADIOLOGY',
        actionPath: 'Radiology & PACS → Report Study & Flag Critical Findings',
        narration:
          'Record DICOM study metadata, write structured findings and impression, and trigger instant critical-finding alerts to the ordering physician whenever urgent pathology is detected.',
        checklist: [
          'Enter findings, impression, and recommendation clearly',
          'Mark critical results for immediate clinician notification',
          'Finalize report so it appears instantly in Doctor and Patient views'
        ]
      }
    ],
    quickQuestions: [
      'How do I process a pending X-ray or CT scan order?',
      'How are critical radiology findings escalated to doctors?'
    ]
  },
  {
    roleId: 'NURSE',
    title: 'Nurse',
    department: 'Nursing, OPD Triage, Inpatient Wards & ICU',
    heroImage: '/assets/images/nurse_triage_station.jpg',
    portraitImage: '/assets/images/portrait_nurse.jpg',
    targetModule: 'CLINICAL',
    overviewSpeech:
      'Welcome to the Nursing workspace. You perform patient triage and vital signs, manage ward bed assignments, chart medication administration, and monitor ICU live vitals.',
    steps: [
      {
        stepTitle: '1. Perform OPD Triage & Record Vital Signs',
        moduleKey: 'CLINICAL',
        actionPath: 'Doctor & Nurse Care → Triage & Vitals',
        narration:
          'Select checked-in patients and record blood pressure, pulse, temperature, SpO2 oxygen saturation, respiratory rate, weight, and triage acuity so doctors immediately see clinical priority.',
        checklist: [
          'Capture complete baseline vital signs accurately',
          'Assign Emergency, Urgent, or Routine triage category',
          'Flag abnormal vitals immediately for clinical safety alerts'
        ]
      },
      {
        stepTitle: '2. Manage Ward Beds, Admissions & Nursing Notes',
        moduleKey: 'WARDS',
        actionPath: 'Wards & Free Beds → Bed Matrix & Nursing Care',
        narration:
          'Check real-time vacant beds across wards, admit patients to assigned beds, record shift nursing observations, and coordinate smooth discharge clearances.',
        checklist: [
          'Inspect real-time free, occupied, and cleaning bed statuses',
          'Document shift handovers and medication administration times',
          'Monitor critical patients continuously in ICU & Live Vitals'
        ]
      }
    ],
    quickQuestions: [
      'How do I record patient triage vital signs?',
      'How do I check available hospital beds and admit a patient?',
      'Where do I monitor ICU patient vitals?'
    ]
  },
  {
    roleId: 'PHARMACIST',
    title: 'Pharmacist',
    department: 'Hospital Pharmacy & Inventory Formulary',
    heroImage: '/assets/images/pharmacy_dispensary_real.jpg',
    portraitImage: '/assets/images/portrait_pharmacist.jpg',
    targetModule: 'PHARMACY',
    overviewSpeech:
      'Welcome to the Pharmacy workspace. You review electronic prescriptions, check drug safety and batch expiry dates using FEFO stock rotation, dispense medications, and manage formulary stock.',
    steps: [
      {
        stepTitle: '1. Review Incoming Doctor Prescriptions',
        moduleKey: 'PHARMACY',
        actionPath: 'Pharmacy & Medicine → Pending Prescriptions Queue',
        narration:
          'All doctor prescriptions arrive automatically in your pending queue. Verify patient identity, dosage, allergy safety, and stock availability before dispensing.',
        checklist: [
          'Inspect drug name, strength, dosage instructions, and quantity',
          'Verify patient allergy status before releasing medicine'
        ]
      },
      {
        stepTitle: '2. Dispense Using FEFO Batch Tracking & Manage Stock',
        moduleKey: 'PHARMACY',
        actionPath: 'Pharmacy & Medicine → Dispense / Inventory & Expiry Batches',
        narration:
          'Dispense medications from the earliest-expiring valid batch so stock levels deduct automatically in PostgreSQL, low-stock alerts trigger on time, and duplicate dispensing is prevented.',
        checklist: [
          'Dispense verified batch and counsel the patient on usage',
          'Monitor low-stock and near-expiry alerts daily',
          'Coordinate restock purchase orders with Supplies & Purchasing'
        ]
      }
    ],
    quickQuestions: [
      'How do I dispense a pending prescription?',
      'How do I add a new medicine batch or check expiring stock?'
    ]
  },
  {
    roleId: 'LAB_TECHNICIAN',
    title: 'Lab Technician',
    department: 'Clinical Laboratory, Pathology & Blood Bank',
    heroImage: '/assets/images/laboratory_pathology_real.jpg',
    portraitImage: '/assets/images/portrait_lab_scientist.jpg',
    targetModule: 'LABORATORY',
    overviewSpeech:
      'Welcome to the Laboratory and Pathology workspace. You collect and barcode specimens, run diagnostic assays, verify reference ranges, flag panic values, and support Blood Bank cross-matching.',
    steps: [
      {
        stepTitle: '1. Accession Samples & Generate Specimen Barcodes',
        moduleKey: 'LABORATORY',
        actionPath: 'Laboratory & Pathology → Pending Test Orders',
        narration:
          'Receive lab requests directly from doctors and emergency care. Collect the blood, urine, or tissue specimen and generate a unique specimen accession barcode to track chain of custody.',
        checklist: [
          'Confirm patient MRN and requested test panel',
          'Log specimen collection timestamp and barcode ID'
        ]
      },
      {
        stepTitle: '2. Enter Results, Verify & Trigger Panic Alerts',
        moduleKey: 'LABORATORY',
        actionPath: 'Laboratory & Pathology → Enter & Verify Results',
        narration:
          'Enter numeric or qualitative test values, validate against reference ranges, and release verified results immediately to the requesting clinician with automatic critical panic alerts when values are dangerous.',
        checklist: [
          'Record accurate values and units with reference ranges',
          'Verify and sign off results so clinicians see them immediately',
          'Manage donor screening and blood unit cross-matches in Blood Bank'
        ]
      }
    ],
    quickQuestions: [
      'How do I collect a sample and enter lab test results?',
      'How do I manage blood bank stock and cross-matching?'
    ]
  },
  {
    roleId: 'RECEPTIONIST',
    title: 'Receptionist',
    department: 'Front Desk, Patient Registration & OPD Check-In',
    heroImage: '/assets/images/patient_registration_archive_real.jpg',
    portraitImage: '/assets/images/portrait_receptionist.jpg',
    targetModule: 'PATIENTS',
    overviewSpeech:
      'Welcome to the Front Desk Reception workspace. You register new patients into the Master Patient Index, print Official Hospital Registration ID Cards, check patients into OPD queues, and manage appointments.',
    steps: [
      {
        stepTitle: '1. Register New Patient & Auto-Create Medical Folder',
        moduleKey: 'PATIENTS',
        actionPath: 'Patients & Folders → Register New Patient',
        narration:
          'Search the Master Patient Index first to avoid duplicates. When registering a new patient, the system automatically assigns a unique MRN and creates their tracked physical and digital medical folder.',
        checklist: [
          'Enter full name, date of birth, gender, phone, blood group, and NHIS ID',
          'Verify automatic MRN and medical folder assignment',
          'Click Generate Registration ID Card to print or download their official Hospital ID Card'
        ]
      },
      {
        stepTitle: '2. Check In Patient to OPD Queue',
        moduleKey: 'CLINICAL',
        actionPath: 'Patients & Folders / Doctor & Nurse Care → OPD Check-In',
        narration:
          'Check returning or newly registered patients into the Outpatient Department queue so nurses can immediately capture triage vital signs and doctors can call them in.',
        checklist: [
          'Select visit type (OPD, Follow-Up, Specialist, or Emergency)',
          'Confirm patient appears immediately on the Nurse Triage queue',
          'Direct patient to Billing & Payments for cash, MoMo, or NHIS clearance'
        ]
      }
    ],
    quickQuestions: [
      'How do I register a new patient and print their Hospital ID Card?',
      'How do I check a patient into the OPD queue?'
    ]
  },
  {
    roleId: 'FOLDER_RETRIEVER',
    title: 'File Archivist (Folder Retriever)',
    department: 'Medical Records Room & Physical Folder Custody',
    heroImage: '/assets/images/medical_records_archive_real.jpg',
    portraitImage: '/assets/images/portrait_archivist.jpg',
    targetModule: 'PATIENTS',
    overviewSpeech:
      'Welcome to the Medical Records Archive workspace. You locate physical patient folders by shelf and rack code, track folder dispatch to clinics, and log verified returns back to the archive.',
    steps: [
      {
        stepTitle: '1. Locate Patient Folder by MRN & Shelf Code',
        moduleKey: 'PATIENTS',
        actionPath: 'Patients & Folders → Medical Folder Archive Tab',
        narration:
          'Search by patient name or Medical Record Number to see the exact archive room, rack, and shelf location for every paper patient folder.',
        checklist: [
          'Match MRN and folder barcode against archive shelf location',
          'Verify folder condition before dispatching to consulting room'
        ]
      },
      {
        stepTitle: '2. Record Chain-of-Custody Dispatch & Return',
        moduleKey: 'PATIENTS',
        actionPath: 'Medical Folder Archive → Dispatch to Clinic / Mark Returned',
        narration:
          'Log every folder movement with destination clinic, receiving staff member, and return timestamp so zero medical records are ever misplaced.',
        checklist: [
          'Update folder status to IN_CLINIC upon delivery',
          'Log verified RETURNED status when archived back on shelf'
        ]
      }
    ],
    quickQuestions: [
      'How do I find a patient folder shelf location?',
      'How do I track folder dispatch and return?'
    ]
  },
  {
    roleId: 'ACCOUNTANT',
    title: 'Accountant',
    department: 'Hospital Billing, Multi-Gateway Payments & NHIA Claims',
    heroImage: '/assets/images/nhia_claims_center_real.jpg',
    portraitImage: '/assets/images/portrait_accountant.jpg',
    targetModule: 'BILLING',
    overviewSpeech:
      'Welcome to the Billing and Finance workspace. You generate patient invoices with automatic totals, collect Cash, Mobile Money, Card, and Bank payments, issue receipts, and submit NHIA insurance claims.',
    steps: [
      {
        stepTitle: '1. Generate Patient Invoice & Verify Automated Totals',
        moduleKey: 'BILLING',
        actionPath: 'Billing & Payments → Create Patient Invoice',
        narration:
          'Select the patient encounter and add consultation, lab, imaging, pharmacy, or ward line items. The backend automatically calculates subtotals, insurance splits, and exact balance due.',
        checklist: [
          'Select Cash, NHIS, Private Insurance, or Split payor mode',
          'Confirm backend-calculated totals and invoice number'
        ]
      },
      {
        stepTitle: '2. Collect Payment (Cash, MoMo, Card, Bank) & Print Receipt',
        moduleKey: 'BILLING',
        actionPath: 'Billing & Payments → Record Payment / Multi-Gateway Checkout',
        narration:
          'Accept Cash, MTN/Telecel/AT Mobile Money, Visa/Mastercard via Paystack or Hubtel, or verified Bank Deposits. Balances update atomically in PostgreSQL and printable receipts are generated instantly.',
        checklist: [
          'Never store raw card PINs or CVV codes — use secure gateway flow',
          'Verify invoice transitions automatically to PAID when balance hits zero',
          'Print or export official payment receipt for the patient'
        ]
      },
      {
        stepTitle: '3. Submit & Reconcile NHIA / Insurance Claims',
        moduleKey: 'NHIA_CLAIMS',
        actionPath: 'NHIA / NHIS Claims → Generate & Track Claims',
        narration:
          'Batch NHIS-covered encounters, validate G-DRG tariff codes, submit claims, and track reimbursements cleanly.',
        checklist: [
          'Verify NHIS membership number and covered diagnosis codes',
          'Review financial reports and daily cash reconciliation'
        ]
      }
    ],
    quickQuestions: [
      'How do I create a patient bill and collect Mobile Money payment?',
      'How do I submit an NHIA insurance claim?',
      'Where do I print a payment receipt?'
    ]
  },
  {
    roleId: 'HR_MANAGER',
    title: 'HR Manager',
    department: 'Human Resources, Shifts, Attendance & Licensing',
    heroImage: '/assets/images/hr_medical_staff_real.jpg',
    portraitImage: '/assets/images/portrait_hr_manager.jpg',
    targetModule: 'HR',
    overviewSpeech:
      'Welcome to the Human Resources workspace. You manage hospital staff profiles, duty rosters, daily clock-in and clock-out attendance, regulatory license verification, and staff leave approvals.',
    steps: [
      {
        stepTitle: '1. Manage Staff Registry & Regulatory License Verification',
        moduleKey: 'HR',
        actionPath: 'Staff, Shifts & Leave → Staff Directory & Credentials',
        narration:
          'Maintain verified records for every doctor, nurse, pharmacist, and technician, tracking professional council PINs and license expiry dates to keep the hospital fully compliant.',
        checklist: [
          'Verify medical, nursing, and pharmacy council licenses',
          'Track expiring certifications ahead of renewal deadlines'
        ]
      },
      {
        stepTitle: '2. Track Shift Rosters, Clock-In/Out & Leave Requests',
        moduleKey: 'HR',
        actionPath: 'Staff, Shifts & Leave → Attendance & Leave Tabs',
        narration:
          'Record staff shift clock-ins and clock-outs, monitor ward staffing coverage across morning, afternoon, and night shifts, and review or approve staff leave applications.',
        checklist: [
          'Ensure continuous 24/7 clinical shift coverage across wards and emergency',
          'Review and adjudicate staff leave requests with full audit logging'
        ]
      }
    ],
    quickQuestions: [
      'How do staff clock in and clock out for shifts?',
      'How do I verify a doctor or nurse professional license?'
    ]
  },
  {
    roleId: 'PATIENT',
    title: 'Patient Self-Service Portal',
    department: 'Personal Health Records, Appointments & Hospital ID Card',
    heroImage: '/assets/images/hospital_hero_exterior.jpg',
    portraitImage: '/assets/images/portrait_patient.jpg',
    targetModule: 'PATIENT_PORTAL',
    overviewSpeech:
      'Welcome to your Patient Self-Service Portal. Here you can view your personal medical history, prescriptions, lab results, bills, appointments, join video doctor visits, and download your Official Hospital Membership ID Card.',
    steps: [
      {
        stepTitle: '1. View Visits, Prescriptions & Lab Results Safely',
        moduleKey: 'PATIENT_PORTAL',
        actionPath: 'Patient Self-Service → My Visits, Lab Results & Medications',
        narration:
          'Your Patient Portal is strictly private to your own health record. Check your recent doctor consultations, active medications, laboratory reports, and billing statements anytime.',
        checklist: [
          'Review doctor diagnosis notes and prescribed medication instructions',
          'Check verified lab results and upcoming appointment dates'
        ]
      },
      {
        stepTitle: '2. Print or Download Your Official Hospital Membership ID Card',
        moduleKey: 'PATIENT_PORTAL',
        actionPath: 'Patient Self-Service → My Hospital ID Card (or Header → My ID Card)',
        narration:
          'Click My Hospital ID Card to view both the front and back of your official hospital registration card, complete with your MRN, blood group, verification seal, and one-click print or high-resolution PNG download.',
        checklist: [
          'Verify your full name, MRN, and blood group on the card',
          'Print front and back or download a PNG copy to your phone'
        ]
      },
      {
        stepTitle: '3. Join Voice or Video Doctor Visits',
        moduleKey: 'TELEMEDICINE',
        actionPath: 'Header → Voice & Video Calls / Video Visits',
        narration:
          'Answer incoming telemedicine calls from your doctor or join your scheduled video consultation directly from your phone or computer browser.',
        checklist: [
          'Allow microphone and camera permissions when prompted',
          'Switch cleanly between video and voice-only mode anytime'
        ]
      }
    ],
    quickQuestions: [
      'How do I download my Official Hospital Membership ID Card?',
      'Where do I see my lab results and prescriptions?',
      'How do I join a video visit with my doctor?'
    ]
  },
  {
    roleId: 'DEVELOPER',
    title: 'GBS Developer Control Center',
    department: 'Unlisted Platform Engineering & Multi-Tenant Operations',
    heroImage: '/assets/images/developer_control_center_real.jpg',
    portraitImage: '/assets/images/portrait_developer.jpg',
    targetModule: 'DEVELOPER_NOC',
    devOnly: true,
    overviewSpeech:
      'Welcome to the unlisted GBS Developer Control Center. You hold exclusive authority over multi-tenant onboarding, institutional Administrator approvals, live countdowns, backups, RCCE governance, and live 12-phase readiness diagnostics.',
    steps: [
      {
        stepTitle: '1. Multi-Tenant Provisioning, Countdowns & SaaS Analytics',
        moduleKey: 'DEVELOPER_NOC',
        actionPath: 'System Control Center → Registered Hospital Facilities & Analytics Center',
        narration:
          'Review hospital onboarding registrations, verify contacts, approve and provision tenants automatically, monitor real-time trial/subscription countdowns, and track platform growth, retention, churn, and revenue.',
        checklist: [
          'Approve institutional Administrators (regular hospital staff are approved by Hospital Admins)',
          'Verify contacts, extend/reset subscriptions, and inspect per-tenant usage & storage',
          'Track live facility GPS telemetry exclusively within the Developer Control Center'
        ]
      },
      {
        stepTitle: '2. Remote Ops, 12-Phase Working-System Audit & SHA-256 Backups',
        moduleKey: 'DEVELOPER_NOC',
        actionPath: 'System Control Center → Advanced Ops, RCCE Console & Database Backups',
        narration:
          'Inspect live PostgreSQL pool health, cache-hit ratio, 8-card connection diagnostics, 8-tab GBS-RCCE governance, SHA-256 verified 126-model backups, and the live 12-Phase Working-System Scorecard.',
        checklist: [
          'Verify 12/12 Working-System readiness and SHA-256 audit chain integrity',
          'Create and SHA-256 verify full PostgreSQL backups before maintenance',
          'Confirm clinical emergency paths remain unlocked even during subscription locks'
        ]
      }
    ],
    quickQuestions: [
      'Who approves institutional Administrators versus hospital staff?',
      'Where do I check the 12-Phase Working-System Scorecard and DB pool health?'
    ]
  }
];

export function getVisibleRoleWalkthroughs(isDeveloperAuthenticated = false) {
  return ROLE_WALKTHROUGHS.filter((w) => !w.devOnly || Boolean(isDeveloperAuthenticated));
}

export function getRoleWalkthrough(roleId, isDeveloperAuthenticated = false) {
  const visible = getVisibleRoleWalkthroughs(isDeveloperAuthenticated);
  return visible.find((w) => w.roleId === roleId) || visible[0];
}

/**
 * Deterministic, truthful AI Voice Assistant Responder for Hospital Workflows
 */
export function answerRoleAssistantQuery(rawQuery, activeRole = 'DOCTOR', isDeveloperAuthenticated = false) {
  const q = String(rawQuery || '').trim().toLowerCase();
  const current = getRoleWalkthrough(activeRole, isDeveloperAuthenticated);

  if (!q) {
    return {
      answer: current.overviewSpeech,
      targetModule: current.targetModule,
      suggestedSteps: current.steps.map((s) => s.stepTitle)
    };
  }

  if (/(id card|membership card|registration card|print card)/i.test(q)) {
    return {
      answer:
        'To generate an Official Hospital Registration or Membership ID Card, click My ID Card in the top header for your own card, open Patient Management and click ID Card beside any patient, or click ID Card next to any approved staff member in the Registered Users directory. You can print both front and back or download a high-resolution PNG.',
      targetModule: activeRole === 'PATIENT' ? 'PATIENT_PORTAL' : 'PATIENTS',
      suggestedSteps: ['Open My ID Card in Header', 'Or open Patients & Folders → Click ID Card', 'Click Print Front & Back or Download PNG']
    };
  }

  if (/(approve|staff|admin|signup|register account)/i.test(q)) {
    return {
      answer:
        'Hospital staff accounts (doctors, nurses, pharmacists, lab technicians, receptionists, accountants, HR, and patients) are reviewed and approved by the Hospital Administrator via the Registered Users dropdown in the top header. Institutional Administrator accounts are exclusively approved by the GBS Platform Developer.',
      targetModule: 'EXECUTIVE_BI',
      suggestedSteps: ['Click Registered Users in top header', 'Select the staff role row to inspect pending accounts', 'Click Approve to activate and audit the account']
    };
  }

  if (/(register patient|new patient|mrn|folder|check in|opd queue)/i.test(q)) {
    return {
      answer:
        'Open Patients & Folders to register a new patient. The system automatically creates a unique Medical Record Number and tracked medical folder, lets you print their Official Hospital ID Card immediately, and checks them into the OPD queue for Nurse Triage.',
      targetModule: 'PATIENTS',
      suggestedSteps: ['Open 1. Patients & Folders', 'Register patient or search existing MPI record', 'Check patient into OPD Queue for Nurse Triage']
    };
  }

  if (/(triage|vital|blood pressure|ward|bed|admit|\bicu\b)/i.test(q)) {
    return {
      answer:
        'Nurses record patient triage vital signs in Doctor & Nurse Care so doctors immediately see clinical priority. To assign inpatient beds or monitor admissions, open Wards & Free Beds, or open ICU & Live Vitals for critical care monitoring.',
      targetModule: /(ward|bed|admit)/i.test(q) ? 'WARDS' : /\bicu\b/i.test(q) ? 'ICU' : 'CLINICAL',
      suggestedSteps: ['Open Doctor & Nurse Care → Triage & Vitals', 'Enter BP, Pulse, Temp, SpO2 & acuity', 'Assign inpatient beds inside Wards & Free Beds']
    };
  }

  if (/(prescri|medicine|pharmacy|dispense|stock|batch|expiry)/i.test(q)) {
    return {
      answer:
        'Doctors issue electronic prescriptions during consultation in Doctor & Nurse Care. Pharmacists open Pharmacy & Medicine to view the pending prescription queue, verify allergy safety, and dispense using FEFO batch expiry tracking with automatic stock deduction.',
      targetModule: 'PHARMACY',
      suggestedSteps: ['Doctor submits e-prescription in Clinical Care', 'Pharmacist opens 5. Pharmacy & Medicine', 'Verify batch expiry and click Dispense']
    };
  }

  if (/(\blab\b|laboratory|lab test|sample|pathology|blood bank|x-ray|radiology|\bct\b|\bmri\b|scan|\bpacs\b)/i.test(q)) {
    const isRad = /(x-ray|radiology|\bct\b|\bmri\b|scan|\bpacs\b)/i.test(q);
    return {
      answer: isRad
        ? 'Radiologists open Radiology & PACS to view pending X-ray, CT, MRI, and ultrasound requests, acquire DICOM studies, and sign off diagnostic reports with automatic critical-finding alerts.'
        : 'Lab Technicians open Laboratory & Pathology to accession specimens with barcodes, enter test values against reference ranges, and release verified results immediately to the ordering doctor.',
      targetModule: isRad ? 'RADIOLOGY' : 'LABORATORY',
      suggestedSteps: isRad
        ? ['Open 11. Radiology & PACS', 'Select pending modality study', 'Acquire study and publish verified report']
        : ['Open 10. Laboratory & Pathology', 'Barcode-accession specimen', 'Enter and verify results (critical values alert automatically)']
    };
  }

  if (/(bill|invoice|pay|momo|mobile money|card|receipt|\bnhis\b|\bnhia\b|insurance|claim)/i.test(q)) {
    const isClaim = /(\bnhis\b|\bnhia\b|claim|insurance)/i.test(q);
    return {
      answer: isClaim
        ? 'Open NHIA / NHIS Claims to batch insured patient encounters, verify G-DRG tariff codes, submit claims, and track reimbursement status.'
        : 'Open Billing & Payments to generate patient invoices with automated backend totals, collect Cash, Mobile Money (MTN/Telecel/AT), Visa/Mastercard, or verified Bank Deposits, and print official receipts.',
      targetModule: isClaim ? 'NHIA_CLAIMS' : 'BILLING',
      suggestedSteps: isClaim
        ? ['Open 16. NHIA / NHIS Claims', 'Validate NHIS ID and G-DRG tariffs', 'Submit and track claim reimbursement']
        : ['Open 15. Billing & Payments', 'Generate invoice from encounter', 'Record payment and print receipt']
    };
  }

  if (/(call|video|voice|meeting|conference|camera|telemedicine)/i.test(q)) {
    return {
      answer:
        'Click Voice & Video Calls in the top header to place a live 1-on-1 voice or video call to any active hospital user, or launch a multi-camera conference room. You can also run live patient video visits inside Video Visits & Maps.',
      targetModule: 'TELEMEDICINE',
      suggestedSteps: ['Click Voice & Video Calls in Header', 'Search contact or start Multi-Camera Conference', 'Allow camera & mic permissions in browser']
    };
  }

  if (/(clock in|clock out|shift|leave|license|\bhr\b)/i.test(q)) {
    return {
      answer:
        'Open Staff, Shifts & Leave to clock staff in and out for shifts, verify medical and nursing council licenses, manage duty rosters, and review leave applications.',
      targetModule: 'HR',
      suggestedSteps: ['Open 18. Staff, Shifts & Leave', 'Record Clock-In / Clock-Out attendance', 'Verify licenses or approve leave requests']
    };
  }

  if (/(language|country|currency|dark|light|contrast|theme|font|text size)/i.test(q)) {
    return {
      answer:
        'Use the top header controls anytime to switch among 10 international languages including Arabic right-to-left, pick from 50 countries with local currencies, or toggle Dark, Light, High-Contrast, and adjustable text sizes.',
      targetModule: current.targetModule,
      suggestedSteps: ['Use Language & Country selectors in Header', 'Use Display & Accessibility button for Light/Dark/High-Contrast/Text Size']
    };
  }

  if (/(migrat|excel|csv|sql|import|rollback)/i.test(q)) {
    return {
      answer:
        'The Enterprise Migration Hub supports real Microsoft Excel (.xlsx/.xls), CSV/TSV, PostgreSQL/MySQL SQL dumps, and REST API/Firebase JSON imports with automatic field mapping, duplicate detection, human approval gates, and one-click atomic rollback.',
      targetModule: 'MIGRATION',
      suggestedSteps: ['Open Data Migration Hub', 'Upload .xlsx, .sql, .csv, or .json file', 'Map fields, validate, approve, and execute (rollback available)']
    };
  }

  if (/(demo|practice|learn|training)/i.test(q)) {
    return {
      answer:
        'Supervised Training Demo Mode lets new users practice every real workflow across hospital dashboards with up to 10 live trial entries safely tracked in PostgreSQL, mirroring exact production behavior while protecting live clinical records.',
      targetModule: current.targetModule,
      suggestedSteps: ['Launch Supervised Demo from the Main Login Page', 'Follow the step-by-step Role Walkthrough presentation', 'Sign in with approved credentials for full Live Production']
    };
  }

  if (isDeveloperAuthenticated && /(developer|tenant|countdown|scorecard|backup|pool|analytics)/i.test(q)) {
    return {
      answer:
        'Inside the unlisted System Control Center, you can approve and provision hospital tenants, verify contacts, reset tenant admins or subscriptions, inspect live SaaS Analytics, run SHA-256 126-model backups, and review the live 12-Phase Working-System Scorecard.',
      targetModule: 'DEVELOPER_NOC',
      suggestedSteps: ['Open 26. System Control Center', 'Review Tenant Lifecycle & Analytics Center', 'Inspect 12-Phase Scorecard & Pool Diagnostics']
    };
  }

  // Default role-contextual answer
  return {
    answer: `${current.overviewSpeech} Your primary workspace is ${current.department}. Key workflow steps: ${current.steps.map((s) => s.stepTitle).join('; ')}.`,
    targetModule: current.targetModule,
    suggestedSteps: current.steps.map((s) => s.stepTitle)
  };
}
