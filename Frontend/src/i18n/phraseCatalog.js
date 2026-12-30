/**
 * GBS Hospital Management System — Full-System 10-Language Clinical & UI Phrase Catalog
 * Covers buttons, table headers, form labels, clinical terminology, billing/payments,
 * attendance security, voice/video calling, membership ID cards, migration, and status badges.
 * Automatically merges all keys from TRANSLATIONS in translations.js as single source of truth.
 * Supported: en, fr, es, pt, ar (RTL), sw, tw, de, hi, zh
 */

import { TRANSLATIONS } from './translations.js';

// [English, fr, es, pt, ar, sw, tw, de, hi, zh]
const PHRASE_MATRIX = [
  // Common Actions & Buttons
  ['Status', 'Statut', 'Estado', 'Status', 'الحالة', 'Hali', 'Tebea', 'Status', 'स्थिति', '状态'],
  ['Cancel', 'Annuler', 'Cancelar', 'Cancelar', 'إلغاء', 'Ghairi', 'Twa mu', 'Abbrechen', 'रद्द करें', '取消'],
  ['Close', 'Fermer', 'Cerrar', 'Fechar', 'إغلاق', 'Funga', 'To mu', 'Schließen', 'बंद करें', '关闭'],
  ['Save', 'Enregistrer', 'Guardar', 'Salvar', 'حفظ', 'Hifadhi', 'Kora', 'Speichern', 'सहेजें', '保存'],
  ['Submit', 'Soumettre', 'Enviar', 'Enviar', 'إرسال', 'Wasilisha', 'Fa kɔ', 'Absenden', 'जमा करें', '提交'],
  ['Confirm', 'Confirmer', 'Confirmar', 'Confirmar', 'تأكيد', 'Thibitisha', 'Si so dua', 'Bestätigen', 'पुष्टि करें', '确认'],
  ['Approve', 'Approuver', 'Aprobar', 'Aprovar', 'موافقة', 'Idhinisha', 'Pene so', 'Genehmigen', 'स्वीकृत करें', '批准'],
  ['Reject', 'Rejeter', 'Rechazar', 'Rejeitar', 'رفض', 'Kataa', 'Po', 'Ablehnen', 'अस्वीकार करें', '拒绝'],
  ['Delete', 'Supprimer', 'Eliminar', 'Excluir', 'حذف', 'Futa', 'Popa', 'Löschen', 'हटाएं', '删除'],
  ['Edit', 'Modifier', 'Editar', 'Editar', 'تعديل', 'Hariri', 'Sesa', 'Bearbeiten', 'संपादित करें', '编辑'],
  ['Update', 'Mettre à jour', 'Actualizar', 'Atualizar', 'تحديث', 'Sasisha', 'Sesa foforo', 'Aktualisieren', 'अपडेट करें', '更新'],
  ['Create', 'Créer', 'Crear', 'Criar', 'إنشاء', 'Unda', 'Yɛ foforo', 'Erstellen', 'बनाएं', '创建'],
  ['Add', 'Ajouter', 'Añadir', 'Adicionar', 'إضافة', 'Ongeza', 'Fa ka ho', 'Hinzufügen', 'जोड़ें', '添加'],
  ['Remove', 'Retirer', 'Quitar', 'Remover', 'إزالة', 'Ondoa', 'Yi firi hɔ', 'Entfernen', 'हटाएं', '移除'],
  ['Search', 'Rechercher', 'Buscar', 'Pesquisar', 'بحث', 'Tafuta', 'Hwehwɛ', 'Suchen', 'खोजें', '搜索'],
  ['Filter', 'Filtrer', 'Filtrar', 'Filtrar', 'تصفية', 'Chuja', 'Yi mu', 'Filtern', 'फ़िल्टर', '筛选'],
  ['Reset', 'Réinitialiser', 'Restablecer', 'Redefinir', 'إعادة ضبط', 'Weka upya', 'San hyɛ ase', 'Zurücksetzen', 'रीसेट', '重置'],
  ['View', 'Voir', 'Ver', 'Ver', 'عرض', 'Tazama', 'Hwɛ', 'Ansehen', 'देखें', '查看'],
  ['Open', 'Ouvrir', 'Abrir', 'Abrir', 'فتح', 'Fungua', 'Bue', 'Öffnen', 'खोलें', '打开'],
  ['Download', 'Télécharger', 'Descargar', 'Baixar', 'تنزيل', 'Pakua', 'Twe bra', 'Herunterladen', 'डाउनलोड', '下载'],
  ['Upload', 'Téléverser', 'Subir', 'Enviar arquivo', 'رفع', 'Pakia', 'Fa kɔ soro', 'Hochladen', 'अपलोड', '上传'],
  ['Print', 'Imprimer', 'Imprimir', 'Imprimir', 'طباعة', 'Chapisha', 'Tintim', 'Drucken', 'प्रिंट', '打印'],
  ['Export', 'Exporter', 'Exportar', 'Exportar', 'تصدير', 'Hamisha', 'Yi kɔ abɔnten', 'Exportieren', 'निर्यात', '导出'],
  ['Import', 'Importer', 'Importar', 'Importar', 'استيراد', 'Leta ndani', 'Fa bra mu', 'Importieren', 'आयात', '导入'],
  ['Refresh', 'Actualiser', 'Actualizar', 'Atualizar', 'تحديث', 'Onyesha upya', 'San hwɛ', 'Aktualisieren', 'ताज़ा करें', '刷新'],
  ['Action', 'Action', 'Acción', 'Ação', 'إجراء', 'Hatua', 'Adeyɛ', 'Aktion', 'कार्रवाई', '操作'],
  ['Actions', 'Actions', 'Acciones', 'Ações', 'الإجراءات', 'Vitendo', 'Nneyɛe', 'Aktionen', 'कार्रवाइयाँ', '操作'],
  ['Details', 'Détails', 'Detalles', 'Detalhes', 'التفاصيل', 'Maelezo', 'Nkyerɛkyerɛmu', 'Details', 'विवरण', '详情'],
  ['See List', 'Voir la liste', 'Ver lista', 'Ver lista', 'عرض القائمة', 'Ona Orodha', 'Hwɛ Nkrataa', 'Liste ansehen', 'सूची देखें', '查看列表'],
  ['See Beds', 'Voir les lits', 'Ver camas', 'Ver leitos', 'عرض الأسرّة', 'Ona Vitanda', 'Hwɛ Mpa', 'Betten ansehen', 'बिस्तर देखें', '查看床位'],
  ['See Schedule', 'Voir le planning', 'Ver horario', 'Ver agenda', 'عرض الجدول', 'Ona Ratiba', 'Hwɛ Nhyehyɛe', 'Zeitplan ansehen', 'शेड्यूल देखें', '查看日程'],
  ['Open Dashboard', 'Ouvrir le tableau de bord', 'Abrir panel', 'Abrir painel', 'فتح لوحة التحكم', 'Fungua Dashibodi', 'Bue Dashbɔd', 'Dashboard öffnen', 'डैशबोर्ड खोलें', '打开仪表板'],
  ['Restricted Area', 'Zone restreinte', 'Área restringida', 'Área restrita', 'منطقة محظورة', 'Eneo Lililodhibitiwa', 'Beae a Wɔabra', 'Eingeschränkter Bereich', 'प्रतिबंधित क्षेत्र', '受限区域'],
  ['Real-Life Connected Module', 'Module connecté en temps réel', 'Módulo conectado en vivo', 'Módulo conectado ao vivo', 'وحدة متصلة بالنظام الحي', 'Moduli Iliyounganishwa Moja kwa Moja', 'Dwumadi a Ɛyɛ Adwuma Ampa', 'Live verbundenes Modul', 'लाइव कनेक्टेड मॉड्यूल', '实时联网模块'],
  ['No records available.', 'Aucun enregistrement disponible.', 'No hay registros disponibles.', 'Nenhum registro disponível.', 'لا توجد سجلات متاحة.', 'Hakuna rekodi zinazopatikana.', 'Kyerɛwtohɔ biara nni hɔ.', 'Keine Datensätze verfügbar.', 'कोई रिकॉर्ड उपलब्ध नहीं है।', '暂无可用记录。'],
  ['No records available', 'Aucun enregistrement disponible', 'No hay registros disponibles', 'Nenhum registro disponível', 'لا توجد سجلات متاحة', 'Hakuna rekodi zinazopatikana', 'Kyerɛwtohɔ biara nni hɔ', 'Keine Datensätze verfügbar', 'कोई रिकॉर्ड उपलब्ध नहीं', '暂无可用记录'],
  ['Loading...', 'Chargement...', 'Cargando...', 'Carregando...', 'جارٍ التحميل...', 'Inapakia...', 'Ɛrehwɛ...', 'Wird geladen...', 'लोड हो रहा है...', '正在加载...'],

  // People, Identity & Roles
  ['Patient', 'Patient', 'Paciente', 'Paciente', 'المريض', 'Mgonjwa', 'Ɔyarefo', 'Patient', 'मरीज़', '患者'],
  ['Patients', 'Patients', 'Pacientes', 'Pacientes', 'المرضى', 'Wagonjwa', 'Ayarefo', 'Patienten', 'मरीज़', '患者'],
  ['Patient Name', 'Nom du patient', 'Nombre del paciente', 'Nome do paciente', 'اسم المريض', 'Jina la Mgonjwa', 'Ɔyarefo Din', 'Patientenname', 'मरीज़ का नाम', '患者姓名'],
  ['Patient ID or MRN', 'ID Patient ou MRN', 'ID de paciente o MRN', 'ID do paciente ou MRN', 'معرف المريض أو رقم السجل', 'Kitambulisho cha Mgonjwa au MRN', 'Ɔyarefo Nɔma anaa MRN', 'Patienten-ID oder MRN', 'मरीज़ आईडी या MRN', '患者编号或病历号'],
  ['Patient ID / MRN', 'ID Patient / MRN', 'ID de paciente / MRN', 'ID do paciente / MRN', 'معرف المريض / السجل الطبي', 'Kitambulisho / MRN', 'Ɔyarefo Nɔma / MRN', 'Patienten-ID / MRN', 'मरीज़ आईडी / MRN', '患者编号 / 病历号'],
  ['Patient ID', 'ID Patient', 'ID de paciente', 'ID do paciente', 'معرف المريض', 'Kitambulisho cha Mgonjwa', 'Ɔyarefo Nɔma', 'Patienten-ID', 'मरीज़ आईडी', '患者编号'],
  ['Search patient name or MRN...', 'Rechercher nom du patient ou MRN...', 'Buscar nombre del paciente o MRN...', 'Pesquisar nome do paciente ou MRN...', 'ابحث باسم المريض أو رقم السجل...', 'Tafuta jina la mgonjwa au MRN...', 'Hwehwɛ ɔyarefo din anaa MRN...', 'Patientenname oder MRN suchen...', 'मरीज़ का नाम या MRN खोजें...', '搜索患者姓名或病历号...'],
  ['Full Name', 'Nom complet', 'Nombre completo', 'Nome completo', 'الاسم الكامل', 'Jina Kamili', 'Din Mũ', 'Vollständiger Name', 'पूरा नाम', '全名'],
  ['First Name', 'Prénom', 'Nombre', 'Primeiro nome', 'الاسم الأول', 'Jina la Kwanza', 'Din a Edi Kan', 'Vorname', 'पहला नाम', '名字'],
  ['Last Name', 'Nom de famille', 'Apellido', 'Sobrenome', 'اسم العائلة', 'Jina la Mwisho', 'Abusua Din', 'Nachname', 'उपनाम', '姓氏'],
  ['Gender', 'Sexe', 'Género', 'Gênero', 'الجنس', 'Jinsia', 'Bɔbea', 'Geschlecht', 'लिंग', '性别'],
  ['Male', 'Masculin', 'Masculino', 'Masculino', 'ذكر', 'Mwanaume', 'Ɔbarima', 'Männlich', 'पुरुष', '男'],
  ['Female', 'Féminin', 'Femenino', 'Feminino', 'أنثى', 'Mwanamke', 'Ɔbaa', 'Weiblich', 'महिला', '女'],
  ['Email', 'E-mail', 'Correo electrónico', 'E-mail', 'البريد الإلكتروني', 'Barua pepe', 'Imɛl', 'E-Mail', 'ईमेल', '电子邮件'],
  ['Phone', 'Téléphone', 'Teléfono', 'Telefone', 'الهاتف', 'Simu', 'Telefon', 'Telefon', 'फ़ोन', '电话'],
  ['Phone Number', 'Numéro de téléphone', 'Número de teléfono', 'Número de telefone', 'رقم الهاتف', 'Nambari ya Simu', 'Telefon Nɔma', 'Telefonnummer', 'फ़ोन नंबर', '电话号码'],
  ['Staff', 'Personnel', 'Personal', 'Equipe', 'الموظفون', 'Wafanyakazi', 'Adwumayɛfo', 'Personal', 'स्टाफ', '员工'],
  ['Staff Member', 'Membre du personnel', 'Miembro del personal', 'Membro da equipe', 'عضو الطاقم', 'Mfanyakazi', 'Adwumayɛni', 'Mitarbeiter', 'स्टाफ सदस्य', '员工'],
  ['Staff Name', 'Nom du personnel', 'Nombre del personal', 'Nome do funcionário', 'اسم الموظف', 'Jina la Mfanyakazi', 'Adwumayɛni Din', 'Mitarbeitername', 'कर्मचारी का नाम', '员工姓名'],
  ['Attending Doctor', 'Médecin traitant', 'Médico tratante', 'Médico responsável', 'الطبيب المعالج', 'Daktari Msimamizi', 'Dɔkta a Ɔhwɛ So', 'Behandelnder Arzt', 'उपचार करने वाले डॉक्टर', '主治医生'],
  ['Attending Physician', 'Médecin traitant', 'Médico de cabecera', 'Médico assistente', 'الطبيب المعالج', 'Tabibu Msimamizi', 'Dɔkta Panyin', 'Behandelnder Arzt', 'चिकित्सक', '主治医师'],
  ['Role', 'Rôle', 'Rol', 'Função', 'الدور', 'Jukumu', 'Dwumadi', 'Rolle', 'भूमिका', '角色'],
  ['Department', 'Service', 'Departamento', 'Departamento', 'القسم', 'Idara', 'Asɔeɛ', 'Abteilung', 'विभाग', '科室'],
  ['Category', 'Catégorie', 'Categoría', 'Categoria', 'الفئة', 'Kategoria', 'Kuw', 'Kategorie', 'श्रेणी', '类别'],
  ['Type', 'Type', 'Tipo', 'Tipo', 'النوع', 'Aina', 'Su', 'Typ', 'प्रकार', '类型'],
  ['Priority', 'Priorité', 'Prioridad', 'Prioridade', 'الأولوية', 'Kipaumbele', 'Ade a Ehia', 'Priorität', 'प्राथमिकता', '优先级'],
  ['Priority Level', 'Niveau de priorité', 'Nivel de prioridad', 'Nível de prioridade', 'مستوى الأولوية', 'Kiwango cha Kipaumbele', 'Hia Gyinabea', 'Prioritätsstufe', 'प्राथमिकता स्तर', '优先级别'],
  ['Severity', 'Gravité', 'Gravedad', 'Gravidade', 'الخطورة', 'Ukali', 'Muo', 'Schweregrad', 'गंभीरता', '严重程度'],
  ['Title', 'Titre', 'Título', 'Título', 'العنوان', 'Kichwa', 'Asɛmti', 'Titel', 'शीर्षक', '标题'],
  ['Description', 'Description', 'Descripción', 'Descrição', 'الوصف', 'Maelezo', 'Nkyerɛkyerɛmu', 'Beschreibung', 'विवरण', '描述'],
  ['Code', 'Code', 'Código', 'Código', 'الرمز', 'Msimbo', 'Koodu', 'Code', 'कोड', '代码'],
  ['Reference', 'Référence', 'Referencia', 'Referência', 'المرجع', 'Rejeleo', 'Nnyinaso', 'Referenz', 'संदर्भ', '参考编号'],
  ['Date', 'Date', 'Fecha', 'Data', 'التاريخ', 'Tarehe', 'Da', 'Datum', 'तारीख', '日期'],
  ['Time', 'Heure', 'Hora', 'Hora', 'الوقت', 'Muda', 'Bere', 'Zeit', 'समय', '时间'],
  ['Hours', 'Heures', 'Horas', 'Horas', 'الساعات', 'Saa', 'Nnɔnhwerew', 'Stunden', 'घंटे', '小时'],
  ['Days', 'Jours', 'Días', 'Dias', 'الأيام', 'Siku', 'Nna', 'Tage', 'दिन', '天'],
  ['Start Date', 'Date de début', 'Fecha de inicio', 'Data de início', 'تاريخ البدء', 'Tarehe ya Kuanza', 'Mfiase Da', 'Startdatum', 'प्रारंभ तिथि', '开始日期'],
  ['End Date', 'Date de fin', 'Fecha de fin', 'Data de término', 'تاريخ الانتهاء', 'Tarehe ya Mwisho', 'Awiei Da', 'Enddatum', 'समाप्ति तिथि', '结束日期'],
  ['Expiry Date', 'Date d’expiration', 'Fecha de vencimiento', 'Data de validade', 'تاريخ الانتهاء', 'Tarehe ya Kuisha', 'Bere a Etwam', 'Ablaufdatum', 'समाप्ति तिथि', '有效期'],
  ['Created At', 'Créé le', 'Creado el', 'Criado em', 'تاريخ الإنشاء', 'Iliundwa Mnamo', 'Bere a Wɔyɛe', 'Erstellt am', 'बनाया गया', '创建时间'],
  ['Scheduled Time', 'Heure prévue', 'Hora programada', 'Horário agendado', 'الوقت المجدول', 'Muda Uliopangwa', 'Bere a Wɔahyɛ', 'Geplante Zeit', 'निर्धारित समय', '预约时间'],
  ['Location', 'Emplacement', 'Ubicación', 'Localização', 'الموقع', 'Mahali', 'Beae', 'Standort', 'स्थान', '位置'],
  ['Destination', 'Destination', 'Destino', 'Destino', 'الوجهة', 'Lengo', 'Faako a Ɛrekɔ', 'Ziel', 'गंतव्य', '目的地'],
  ['Distance', 'Distance', 'Distancia', 'Distância', 'المسافة', 'Umbali', 'Kwan Tenten', 'Entfernung', 'दूरी', '距离'],
  ['Method', 'Méthode', 'Método', 'Método', 'الطريقة', 'Njia', 'Ɔkwan', 'Methode', 'विधि', '方式'],

  // Clinical, Diagnostics, Pharmacy, Surgery, ICU, Blood Bank, Mortuary
  ['Intensive Care Unit (ICU)', 'Unité de soins intensifs (USI)', 'Unidad de Cuidados Intensivos (UCI)', 'Unidade de Terapia Intensiva (UTI)', 'وحدة العناية المركزة', 'Kitengo cha Wagonjwa Mahututi (ICU)', 'Ayarefo a Wɔyare Denden (ICU)', 'Intensivstation (ITS)', 'गहन चिकित्सा इकाई (ICU)', '重症监护室 (ICU)'],
  ['Operating Theatre & Surgery', 'Bloc opératoire et chirurgie', 'Quirófano y cirugía', 'Centro cirúrgico e cirurgia', 'غرفة العمليات والجراحة', 'Chumba cha Upasuaji', 'Oprehyɛn Dan ne Oprehyɛn', 'OP-Saal & Chirurgie', 'ऑपरेशन थिएटर और सर्जरी', '手术室与外科'],
  ['Laboratory', 'Laboratoire', 'Laboratorio', 'Laboratório', 'المختبر', 'Maabara', 'Nhwehwɛmudan', 'Labor', 'प्रयोगशाला', '检验科'],
  ['Pharmacy', 'Pharmacie', 'Farmacia', 'Farmácia', 'الصيدلية', 'Famasia', 'Nnurotɔnbea', 'Apotheke', 'फार्मेसी', '药房'],
  ['Order ID', 'ID de commande', 'ID de orden', 'ID do pedido', 'رقم الطلب', 'Nambari ya Agizo', 'Nkrataa Nɔma', 'Auftrags-ID', 'ऑर्डर आईडी', '订单编号'],
  ['Order Type', 'Type de commande', 'Tipo de orden', 'Tipo de pedido', 'نوع الطلب', 'Aina ya Agizo', 'Nkrataa Su', 'Auftragstyp', 'ऑर्डर प्रकार', '订单类型'],
  ['Test Name', 'Nom du test', 'Nombre de la prueba', 'Nome do exame', 'اسم الفحص', 'Jina la Kipimo', 'Nhwehwɛmu Din', 'Testname', 'परीक्षण का नाम', '检验项目'],
  ['Modality', 'Modalité', 'Modalidad', 'Modalidade', 'نوع التصوير', 'Njia ya Picha', 'Mfonini Su', 'Modalität', 'मोडैलिटी', '检查模态'],
  ['CT Scan', 'Scanner CT', 'Tomografía (TC)', 'Tomografia (TC)', 'الأشعة المقطعية', 'Uchunguzi wa CT', 'CT Skan', 'CT-Scan', 'सीटी स्कैन', 'CT 扫描'],
  ['MRI', 'IRM', 'Resonancia Magnética', 'Ressonância Magnética', 'الرنين المغناطيسي', 'Picha ya MRI', 'MRI Mfonini', 'MRT', 'एमआरआई', '核磁共振 (MRI)'],
  ['Clinical Indication', 'Indication clinique', 'Indicación clínica', 'Indicação clínica', 'الداعي السريري', 'Sababu ya Kitabibu', 'Ayaresa Nnyinaso', 'Klinische Indikation', 'नैदानिक संकेत', '临床指征'],
  ['Procedure', 'Procédure', 'Procedimiento', 'Procedimento', 'الإجراء الطبي', 'Utaratibu', 'Ayaresa Nhyehyɛe', 'Eingriff', 'प्रक्रिया', '诊疗项目'],
  ['Specialty', 'Spécialité', 'Especialidad', 'Especialidade', 'التخصص', 'Utaalamu', 'Nimdeɛ Soronko', 'Fachgebiet', 'विशेषज्ञता', '专科'],
  ['Blood Group', 'Groupe sanguin', 'Grupo sanguíneo', 'Tipo sanguíneo', 'فصيلة الدم', 'Kundi la Damu', 'Mogya Kuw', 'Blutgruppe', 'रक्त समूह', '血型'],
  ['Blood / Genotype', 'Groupe sanguin / Génotype', 'Sangre / Genotipo', 'Sangue / Genótipo', 'فصيلة الدم / النمط الجيني', 'Damu / Jenotaipu', 'Mogya / Awosu', 'Blutgruppe / Genotyp', 'रक्त / जीनोटाइप', '血型 / 基因型'],
  ['Component', 'Composant', 'Componente', 'Componente', 'المكوّن', 'Sehemu', 'Fã', 'Komponente', 'घटक', '成分'],
  ['Brand Name', 'Nom de marque', 'Nombre comercial', 'Nome comercial', 'الاسم التجاري', 'Jina la Biashara', 'Adwuma Din', 'Markenname', 'ब्रांड नाम', '商品名'],
  ['Room # & Bed #', 'Chambre et lit', 'Habitación y cama', 'Quarto e leito', 'رقم الغرفة والسرير', 'Chumba na Kitanda', 'Dan ne Mpa Nɔma', 'Zimmer & Bett', 'कमरा और बिस्तर', '病房与床号'],
  ['Safety Override', 'Dérogation de sécurité', 'Anulación de seguridad', 'Substituição de segurança', 'تجاوز السلامة', 'Ubatilishaji wa Usalama', 'Ahobammɔ Nsesae', 'Sicherheitsübersteuerung', 'सुरक्षा ओवरराइड', '安全覆盖'],
  ['Infection Type', 'Type d’infection', 'Tipo de infección', 'Tipo de infecção', 'نوع العدوى', 'Aina ya Maambukizi', 'Yare Mmoawa Su', 'Infektionsart', 'संक्रमण प्रकार', '感染类型'],
  ['Affected Record', 'Dossier concerné', 'Registro afectado', 'Registro afetado', 'السجل المتأثر', 'Rekodi Iliyoathirika', 'Kyerɛwtohɔ a Ɛka Ho', 'Betroffener Datensatz', 'प्रभावित रिकॉर्ड', '受影响记录'],

  // Priority & Status Tags
  ['URGENT', 'URGENT', 'URGENTE', 'URGENTE', 'عاجل', 'DHARURA', 'NTƐM SO', 'DRINGEND', 'अत्यावश्यक', '紧急'],
  ['HIGH', 'ÉLEVÉ', 'ALTO', 'ALTO', 'مرتفع', 'JUU', 'SORO', 'HOCH', 'उच्च', '高'],
  ['NORMAL', 'NORMAL', 'NORMAL', 'NORMAL', 'عادي', 'KAWAIDA', 'FATA', 'NORMAL', 'सामान्य', '正常'],
  ['LOW', 'FAIBLE', 'BAJO', 'BAJO', 'منخفض', 'CHINI', 'FAM', 'NIEDRIG', 'कम', '低'],
  ['ROUTINE', 'ROUTINE', 'RUTINA', 'ROTINA', 'روتيني', 'KAWAIDA', 'DAA DE', 'ROUTINE', 'नियमित', '常规'],
  ['ACTIVE', 'ACTIF', 'ACTIVO', 'ATIVO', 'نشط', 'HAI', 'ƐYƐ ADWUMA', 'AKTIV', 'सक्रिय', '活跃'],
  ['PENDING', 'EN ATTENTE', 'PENDIENTE', 'PENDENTE', 'قيد الانتظار', 'INASUBIRI', 'ƐRETWEƆN', 'AUSSTEHEND', 'लंबित', '待处理'],
  ['COMPLETED', 'TERMINÉ', 'COMPLETADO', 'CONCLUÍDO', 'مكتمل', 'IMEKAMILIKA', 'AWIE', 'ABGESCHLOSSEN', 'पूर्ण', '已完成'],
  ['APPROVED', 'APPROUVÉ', 'APROBADO', 'APROVADO', 'معتمد', 'IMEIDHINISHWA', 'WƆAPENE SO', 'GENEHMIGT', 'स्वीकृत', '已批准'],
  ['REJECTED', 'REJETÉ', 'RECHAZADO', 'REJEITADO', 'مرفوض', 'IMEKATALIWA', 'WƆAPO', 'ABGELEHNT', 'अस्वीकृत', '已拒绝'],
  ['PAID', 'PAYÉ', 'PAGADO', 'PAGO', 'مدفوع', 'IMELIPWA', 'WƆATUA', 'BEZAHLT', 'भुगतान किया गया', '已支付'],
  ['UNPAID', 'IMPAYÉ', 'IMPAGO', 'NÃO PAGO', 'غير مدفوع', 'HAIJALIPWA', 'WƆNTUAE', 'UNBEZAHLT', 'अवैतनिक', '未支付'],

  // Billing, Finance, Payments & NHIS
  ['Amount (GHS)', 'Montant (GHS)', 'Monto (GHS)', 'Valor (GHS)', 'المبلغ (GHS)', 'Kiasi (GHS)', 'Sika Dodow (GHS)', 'Betrag (GHS)', 'राशि (GHS)', '金额 (GHS)'],
  ['Paid (GHS)', 'Payé (GHS)', 'Pagado (GHS)', 'Pago (GHS)', 'المدفوع (GHS)', 'Imelipwa (GHS)', 'Nea Wɔatua (GHS)', 'Bezahlt (GHS)', 'भुगतान (GHS)', '已付 (GHS)'],
  ['Balance Due', 'Solde dû', 'Saldo pendiente', 'Saldo devedor', 'الرصيد المستحق', 'Salio Linalodaiwa', 'Ka a Aka', 'Offener Betrag', 'बकाया राशि', '待付余额'],
  ['Payment Method', 'Mode de paiement', 'Método de pago', 'Forma de pagamento', 'طريقة الدفع', 'Njia ya Malipo', 'Sika Tua Kwan', 'Zahlungsmethode', 'भुगतान विधि', '支付方式'],
  ['Payment Terms', 'Conditions de paiement', 'Condiciones de pago', 'Condições de pagamento', 'شروط الدفع', 'Masharti ya Malipo', 'Sika Tua Nhyehyɛe', 'Zahlungsbedingungen', 'भुगतान शर्तें', '付款条件'],
  ['Bank Transfer', 'Virement bancaire', 'Transferencia bancaria', 'Transferência bancária', 'تحويل بنكي', 'Uhamisho wa Benki', 'Bank Sika Mena', 'Banküberweisung', 'बैंक ट्रांसफर', '银行转账'],
  ['Bank Deposit', 'Dépôt bancaire', 'Depósito bancario', 'Depósito bancário', 'إيداع بنكي', 'Amana ya Benki', 'Bank Sika To', 'Bankeinzahlung', 'बैंक जमा', '银行存款'],
  ['Bank Name', 'Nom de la banque', 'Nombre del banco', 'Nome do banco', 'اسم البنك', 'Jina la Benki', 'Bank Din', 'Bankname', 'बैंक का नाम', '银行名称'],
  ['Deposit Slip / Transfer Ref', 'Bordereau / Référence de virement', 'Comprobante / Referencia', 'Comprovante / Referência', 'إيصال الإيداع / المرجع', 'Risiti / Rejeleo la Uhamisho', 'Bank Krataa / Nnyinaso', 'Einzahlungsbeleg / Referenz', 'जमा पर्ची / संदर्भ', '存款单 / 转账参考号'],
  ['NHIS / Insurance', 'NHIS / Assurance', 'NHIS / Seguro', 'NHIS / Seguro', 'التأمين الصحي', 'NHIS / Bima', 'NHIS / Akwahosan Bima', 'NHIS / Versicherung', 'NHIS / बीमा', '医保 / 保险'],
  ['Service Description', 'Description du service', 'Descripción del servicio', 'Descrição do serviço', 'وصف الخدمة', 'Maelezo ya Huduma', 'Adwuma Nkyerɛkyerɛmu', 'Leistungsbeschreibung', 'सेवा विवरण', '服务说明'],
  ['Staff Salaries Paid', 'Salaires versés', 'Salarios pagados', 'Salários pagos', 'رواتب الموظفين المدفوعة', 'Mishahara Iliyolipwa', 'Adwumayɛfo Akatua', 'Gezahlte Gehälter', 'भुगतान किया गया वेतन', '已发员工薪资'],

  // HR, Attendance Security, Shifts, Procurement, Assets
  ['Shift Type', 'Type de poste', 'Tipo de turno', 'Tipo de turno', 'نوع الوردية', 'Aina ya Zamu', 'Adwuma Bere Su', 'Schichttyp', 'शिफ्ट प्रकार', '班次类型'],
  ['Morning Shift (07:00 - 15:00)', 'Poste du matin (07:00 - 15:00)', 'Turno de mañana (07:00 - 15:00)', 'Turno da manhã (07:00 - 15:00)', 'وردية الصباح (07:00 - 15:00)', 'Zamu ya Asubuhi (07:00 - 15:00)', 'Anɔpa Adwuma (07:00 - 15:00)', 'Frühschicht (07:00 - 15:00)', 'सुबह की शिफ्ट (07:00 - 15:00)', '早班 (07:00 - 15:00)'],
  ['Regulatory Council', 'Conseil de régulation', 'Consejo regulador', 'Conselho regulador', 'المجلس التنظيمي', 'Baraza la Udhibiti', 'Mmara Bagua', 'Aufsichtsrat', 'नियामक परिषद', '监管委员会'],
  ['License Number', 'Numéro de licence', 'Número de licencia', 'Número da licença', 'رقم الترخيص', 'Nambari ya Leseni', 'Tumi Krataa Nɔma', 'Lizenznummer', 'लाइसेंस नंबर', '执业证号'],
  ['Vendor', 'Fournisseur', 'Proveedor', 'Fornecedor', 'المورد', 'Msambazaji', 'Nneɛma Tɔnfo', 'Lieferant', 'विक्रेता', '供应商'],
  ['Inspection Status', 'État de l’inspection', 'Estado de inspección', 'Status da inspeção', 'حالة الفحص', 'Hali ya Ukaguzi', 'Nhwehwɛmu Tebea', 'Prüfstatus', 'निरीक्षण स्थिति', '检查状态'],
  ['Clock In / Out', 'Pointage Entrée / Sortie', 'Fichar Entrada / Salida', 'Registrar Ponto', 'تسجيل الحضور / الانصراف', 'Ingia / Toka Kazini', 'Hyɛ Adwuma Ase / Pue', 'Ein- / Ausstempeln', 'क्लॉक इन / आउट', '考勤打卡'],
  ['Staff Reporting & Workplace Evidence Clock-In', 'Pointage du personnel et preuve de présence', 'Registro de personal y evidencia laboral', 'Registro de ponto e prova presencial', 'تسجيل حضور الموظفين وإثبات موقع العمل', 'Kuripoti Kazini na Uthibitisho wa Eneo', 'Adwumayɛfo Ba ne Adwumabea Adanse', 'Dienstantritt & Arbeitsplatznachweis', 'स्टाफ रिपोर्टिंग और कार्यस्थल प्रमाण क्लॉक-इन', '员工到岗与工作场所验证打卡'],
  ['Submit Proof & Clock In', 'Soumettre la preuve et pointer', 'Enviar prueba y fichar entrada', 'Enviar prova e registrar entrada', 'إرسال الإثبات وتسجيل الحضور', 'Wasilisha Uthibitisho na Ingia Kazini', 'Fa Adanse Kɔ na Hyɛ Adwuma Ase', 'Nachweis senden & einstempeln', 'प्रमाण सबमिट करें और क्लॉक इन करें', '提交证明并上班打卡'],
  ['Bypass (Not Marked Present)', 'Ignorer (Non marqué présent)', 'Omitir (No marcado presente)', 'Ignorar (Não marcado presente)', 'تجاوز (غير مسجل كحاضر)', 'Ruka (Hajaandikwa Yupo)', 'Tra So (Wɔmmɔɔ No Sɛ Ɔwɔ Hɔ)', 'Überspringen (Nicht als anwesend markiert)', 'बायपास (उपस्थित चिह्नित नहीं)', '跳过打卡（不记为出勤）'],
  ['Retry Live Location', 'Réessayer la localisation en direct', 'Reintentar ubicación en vivo', 'Tentar localização ao vivo novamente', 'إعادة محاولة تحديد الموقع المباشر', 'Jaribu Tena Mahali Ulipo', 'San Hwɛ Baabi a Wowɔ Seesei', 'Live-Standort erneut prüfen', 'लाइव लोकेशन पुनः जांचें', '重新检测实时位置'],
  ['Bypass and Access Dashboard', 'Ignorer et accéder au tableau de bord', 'Omitir y acceder al panel', 'Ignorar e acessar o painel', 'تجاوز والدخول إلى لوحة التحكم', 'Ruka na Fungua Dashibodi', 'Tra So na Kɔ Dashboard So', 'Überspringen & Dashboard öffnen', 'बायपास करें और डैशबोर्ड खोलें', '跳过并进入仪表板'],
  ['Live Attendance Register', 'Registre de présence en direct', 'Registro de asistencia en vivo', 'Registro de presença ao vivo', 'سجل الحضور المباشر', 'Daftari la Mahudhurio la Moja kwa Moja', 'Adwuma Ba Nkrataa Seesei', 'Live-Anwesenheitsregister', 'लाइव उपस्थिति रजिस्टर', '实时考勤登记表'],
  ['Daily Report', 'Rapport quotidien', 'Informe diario', 'Relatório diário', 'تقرير يومي', 'Ripoti ya Kila Siku', 'Da Biara Amanneɛbɔ', 'Tagesbericht', 'दैनिक रिपोर्ट', '日报'],
  ['Weekly Report', 'Rapport hebdomadaire', 'Informe semanal', 'Relatório semanal', 'تقرير أسبوعي', 'Ripoti ya Wiki', 'Nnawɔtwe Amanneɛbɔ', 'Wochenbericht', 'साप्ताहिक रिपोर्ट', '周报'],
  ['Monthly Report', 'Rapport mensuel', 'Informe mensual', 'Relatório mensal', 'تقرير شهري', 'Ripoti ya Mwezi', 'Bosome Amanneɛbɔ', 'Monatsbericht', 'मासिक रिपोर्ट', '月报'],
  ['Clock-Out Reminder', 'Rappel de fin de service', 'Recordatorio de salida', 'Lembrete de saída', 'تذكير بتسجيل الانصراف', 'Ukumbusho wa Kutoka Kazini', 'Adwuma Pue Nkaekae', 'Ausstempel-Erinnerung', 'क्लॉक-आउट रिमाइंडर', '下班打卡提醒'],
  ['Missed Clock-Out', 'Sortie non pointée', 'Salida omitida', 'Saída não registrada', 'عدم تسجيل الانصراف', 'Hakuweka Muda wa Kutoka', 'Wampue Adwuma', 'Fehlendes Ausstempeln', 'छूटा हुआ क्लॉक-आउट', '漏打下班卡'],

  // Membership Card, Institutions, Voice/Video Calling, System & Deployment
  ['Member / MRN ID', 'ID Membre / MRN', 'ID Miembro / MRN', 'ID Membro / MRN', 'رقم العضو / السجل', 'Kitambulisho / MRN', 'Kuwba / MRN Nɔma', 'Mitglieds- / MRN-ID', 'सदस्य / MRN आईडी', '会员 / 病历号'],
  ['Card Serial', 'N° de série de carte', 'Serie de tarjeta', 'Série do cartão', 'الرقم التسلسلي للبطاقة', 'Nambari ya Kadi', 'Krataa Nɔma', 'Kartennummer', 'कार्ड सीरियल', '卡片编号'],
  ['Accepted Date', 'Date d’acceptation', 'Fecha de aceptación', 'Data de aceitação', 'تاريخ القبول', 'Tarehe ya Kukubaliwa', 'Da a Wɔgyee Toom', 'Aufnahmedatum', 'स्वीकृति तिथि', '核准日期'],
  ['Valid Through', 'Valide jusqu’au', 'Válido hasta', 'Válido até', 'صالح حتى', 'Halali Hadi', 'Ɛyɛ Adwuma Kosi', 'Gültig bis', 'मान्य अवधि', '有效期至'],
  ['My ID Card', 'Ma carte d’identité', 'Mi credencial', 'Meu cartão', 'بطاقتي الصحية', 'Kadi Yangu', 'Me Krataa', 'Mein Ausweis', 'मेरा आईडी कार्ड', '我的医疗卡'],
  ['Voice & Video Calls', 'Appels voix et vidéo', 'Llamadas de voz y video', 'Chamadas de voz e vídeo', 'مكالمات الصوت والفيديو', 'Simu za Sauti na Video', 'Nne ne Video Frɛ', 'Sprach- & Videoanrufe', 'वॉयस और वीडियो कॉल', '语音与视频通话'],
  ['Install App', 'Installer l’application', 'Instalar aplicación', 'Instalar aplicativo', 'تثبيت التطبيق', 'Sakinisha Programu', 'Hyɛ App No So', 'App installieren', 'ऐप इंस्टॉल करें', '安装应用'],
  ['App Installed', 'Application installée', 'Aplicación instalada', 'Aplicativo instalado', 'التطبيق مثبّت', 'Programu Imesakinishwa', 'Wɔahyɛ App No So', 'App installiert', 'ऐप इंस्टॉल है', '应用已安装'],
  ['Install GBS Hospital App', 'Installer l’application GBS Hospital', 'Instalar la aplicación GBS Hospital', 'Instalar aplicativo GBS Hospital', 'تثبيت تطبيق مستشفى GBS', 'Sakinisha Programu ya GBS Hospital', 'Hyɛ GBS Ayaresabea App No So', 'GBS Hospital App installieren', 'GBS अस्पताल ऐप इंस्टॉल करें', '安装 GBS 医院应用'],
  ['Upgrade Ready — Tap to Refresh', 'Mise à jour prête — Appuyez pour actualiser', 'Actualización lista — Toque para actualizar', 'Atualização pronta — Toque para atualizar', 'التحديث جاهز — اضغط للتحديث', 'Sasisho Tayari — Gusa Kuonyesha Upya', 'Nsesae Foforo Wɔ Hɔ — Mia Na Sesa', 'Update bereit — Tippen zum Aktualisieren', 'अपडेट तैयार है — ताज़ा करने के लिए टैप करें', '新版本就绪 — 点击刷新'],
  ['Voice & Video Guide', 'Guide vocal et vidéo', 'Guía de voz y video', 'Guia de voz e vídeo', 'الدليل الصوتي والمرئي', 'Mwongozo wa Sauti na Video', 'Nne ne Video Akwankyerɛ', 'Sprach- & Video-Guide', 'वॉयस और वीडियो गाइड', '语音与视频指南'],
  ['Private Hospital', 'Hôpital privé', 'Hospital privado', 'Hospital privado', 'مستشفى خاص', 'Hospitali Binafsi', 'Ankorankoro Ayaresabea', 'Privatkrankenhaus', 'निजी अस्पताल', '私立医院'],
  ['Government Hospital', 'Hôpital public', 'Hospital público', 'Hospital público', 'مستشفى حكومي', 'Hospitali ya Serikali', 'Aban Ayaresabea', 'Staatliches Krankenhaus', 'सरकारी अस्पताल', '公立医院'],
  ['Teaching Hospital', 'Hôpital universitaire', 'Hospital universitario', 'Hospital universitário', 'مستشفى تعليمي', 'Hospitali ya Mafunzo', 'Nkyerɛkyerɛ Ayaresabea', 'Universitätsklinikum', 'शिक्षण अस्पताल', '教学医院'],
  ['Specialist Clinic / Medical Center', 'Clinique spécialisée / Centre médical', 'Clínica especializada / Centro médico', 'Clínica especializada / Centro médico', 'عيادة تخصصية / مركز طبي', 'Kliniki Maalum / Kituo cha Afya', 'Ayaresa Asoɛe Soronko', 'Fachklinik / Medizinisches Zentrum', 'विशेषज्ञ क्लिनिक / चिकित्सा केंद्र', '专科诊所 / 医疗中心'],
  ['Days Remaining', 'Jours restants', 'Días restantes', 'Dias restantes', 'الأيام المتبقية', 'Siku Zilizobaki', 'Nna a Aka', 'Verbleibende Tage', 'शेष दिन', '剩余天数'],
  ['Lock State', 'État de verrouillage', 'Estado de bloqueo', 'Estado de bloqueio', 'حالة القفل', 'Hali ya Kufunga', 'Kɔkɔbɔ Tebea', 'Sperrstatus', 'लॉक स्थिति', '锁定状态'],
  ['System Name', 'Nom du système', 'Nombre del sistema', 'Nome do sistema', 'اسم النظام', 'Jina la Mfumo', 'Nhyehyɛe Din', 'Systemname', 'सिस्टम का नाम', '系统名称'],
  ['Deployment Status', 'État du déploiement', 'Estado de despliegue', 'Status da implantação', 'حالة النشر', 'Hali ya Usambazaji', 'Nhyehyɛe Tebea', 'Bereitstellungsstatus', 'डिप्लॉयमेंट स्थिति', '部署状态'],
  ['Latitude', 'Latitude', 'Latitud', 'Latitude', 'خط العرض', 'Latitudo', 'Asase Nkyerɛkyerɛmu (Lat)', 'Breitengrad', 'अक्षांश', '纬度'],
  ['Longitude', 'Longitude', 'Longitud', 'Longitude', 'خط الطول', 'Longitudo', 'Asase Nkyerɛkyerɛmu (Lng)', 'Längengrad', 'देशांतर', '经度'],
  ['Imported', 'Importé', 'Importado', 'Importado', 'تم الاستيراد', 'Imeingizwa', 'Wɔafa Aba Mu', 'Importiert', 'आयातित', '已导入'],

  // Module Workspace Hero Headings & Section Subtitles (All 14 Dedicated Modules)
  ['Voice & Biometric Security Vault', 'Coffre biométrique et authentification vocale', 'Bóveda biométrica y autenticación de voz', 'Cofre biométrico e autenticação de voz', 'خزنة الأمان الصوتي والبيومتري', 'Hifadhi ya Usalama wa Sauti na Biometriki', 'Nne ne Nsa Ahobammɔ Adaka', 'Sprach- & Biometrie-Tresor', 'वॉयस और बायोमेट्रिक सुरक्षा वॉल्ट', '语音与生物识别安全库'],
  ['AI Clinical Assistance & Safety Guardrails', 'Assistance clinique IA et garde-fous de sécurité', 'Asistencia clínica IA y controles de seguridad', 'Assistência clínica de IA e proteção do paciente', 'المساعد السريري بالذكاء الاصطناعي وضوابط السلامة', 'Usaidizi wa Kliniki wa AI na Kinga za Usalama', 'AI Ayaresa Mmoa ne Ahobammɔ', 'KI-Klinikassistenz & Sicherheitsleitplanken', 'एआई क्लिनिकल सहायता और सुरक्षा कवच', 'AI 临床辅助与安全护栏'],
  ['Dental Clinic & Oral Surgery', 'Clinique dentaire et chirurgie buccale', 'Clínica dental y cirugía oral', 'Clínica odontológica e cirurgia oral', 'عيادة الأسنان وجراحة الفم', 'Kliniki ya Meno na Upasuaji wa Kinywa', 'Se Ayaresabea ne Anom Oprehyɛn', 'Zahnklinik & Oralchirurgie', 'दंत क्लिनिक और ओरल सर्जरी', '口腔科与口腔外科'],
  ['Ophthalmology & Eye Clinic', 'Ophtalmologie et clinique ophtalmologique', 'Oftalmología y clínica ocular', 'Oftalmologia e clínica oftalmológica', 'طب وجراحة العيون', 'Kliniki ya Macho', 'Aniwa Ayaresabea', 'Augenheilkunde & Augenklinik', 'नेत्र विज्ञान और नेत्र क्लिनिक', '眼科诊所'],
  ['ICU & Live Vitals Monitoring', 'USI et surveillance des signes vitaux en direct', 'UCI y monitoreo de signos vitales en vivo', 'UTI e monitoramento de sinais vitais ao vivo', 'العناية المركزة ومراقبة العلامات الحيوية', 'ICU na Ufuatiliaji wa Dalili Muhimu', 'ICU ne Ahoɔden Nsɛnkyerɛnne Hwɛ', 'Intensivstation & Live-Vitalwerte', 'आईसीयू और लाइव वाइटल्स मॉनिटरिंग', '重症监护与实时生命体征监测'],
  ['Laboratory & Pathology Diagnostics', 'Laboratoire et diagnostics anatomopathologiques', 'Laboratorio y diagnóstico patológico', 'Laboratório e diagnóstico patológico', 'المختبر وتشخيص الأمراض', 'Maabara na Uchunguzi wa Magonjwa', 'Nhwehwɛmudan ne Nyarewa Nhwehwɛmu', 'Labor- & Pathologiediagnostik', 'प्रयोगशाला और पैथोलॉजी जांच', '检验科与病理诊断'],
  ['Radiology & PACS Imaging Center', 'Centre d’imagerie radiologique et PACS', 'Centro de radiología e imágenes PACS', 'Centro de radiologia e imagens PACS', 'الأشعة ومركز التصوير الطبي PACS', 'Radiolojia na Kituo cha Picha za PACS', 'X-Ray ne PACS Mfonini Asoɛe', 'Radiologie & PACS-Bildgebung', 'रेडियोलॉजी और PACS इमेजिंग केंद्र', '放射科与 PACS 影像中心'],
  ['Executive BI & Hospital Administration', 'BI exécutif et administration hospitalière', 'BI ejecutivo y administración hospitalaria', 'BI executivo e administração hospitalar', 'ذكاء الأعمال التنفيذي وإدارة المستشفى', 'Uchambuzi wa Utendaji na Usimamizi wa Hospitali', 'Ayaresabea Akandifo ne Nkontaabu', 'Executive BI & Krankenhausverwaltung', 'एग्जीक्यूटिव बीआई और अस्पताल प्रशासन', '院务决策分析与行政管理'],
  ['Data Migration & Import Hub', 'Centre de migration et d’importation de données', 'Centro de migración e importación de datos', 'Centro de migração e importação de dados', 'مركز ترحيل واستيراد البيانات', 'Kituo cha Uhamishaji na Uingizaji wa Data', 'Data Nsesae ne Baabi a Wɔfa Data Ba', 'Datenmigration & Import-Hub', 'डेटा माइग्रेशन और इम्पोर्ट हब', '数据迁移与导入中心'],
  ['GBS Data Migration Centre', 'Centre de migration de données GBS', 'Centro de migración de datos GBS', 'Centro de migração de dados GBS', 'مركز ترحيل البيانات GBS', 'Kituo cha Uhamishaji Data cha GBS', 'GBS Data Nsesae Asoɛe', 'GBS Datenmigrationszentrum', 'GBS डेटा माइग्रेशन केंद्र', 'GBS 数据迁移中心'],
  ['Document Scanner & OCR Extractor', 'Scanner de documents et extraction OCR', 'Escáner de documentos y OCR', 'Scanner de documentos e OCR', 'ماسح المستندات واستخراج النصوص', 'Kichanganuzi cha Nyaraka na OCR', 'Nkrataa Hwɛfo ne Nsɛm Twe', 'Dokumentenscanner & OCR', 'दस्तावेज़ स्कैनर और ओसीआर', '文档扫描与 OCR 提取'],
  ['Source Data Profiling', 'Profilage des données sources', 'Perfilado de datos fuente', 'Perfilamento de dados de origem', 'تحليل جودة البيانات المصدرية', 'Uchambuzi wa Ubora wa Data', 'Data Nhwehwɛmu', 'Quelldaten-Profiling', 'स्रोत डेटा प्रोफाइलिंग', '源数据分析与评估'],
  ['Role & Permission Mapping', 'Correspondance des rôles et permissions', 'Mapeo de roles y permisos', 'Mapeamento de funções e permissões', 'تعيين الأدوار والصلاحيات', 'Uwiano wa Majukumu na Ruhusa', 'Adwuma ne Tumi Nkyekyɛmu', 'Rollen- & Rechtezuordnung', 'भूमिका और अनुमति मैपिंग', '角色与权限映射'],
  ['Isolated Test Migration', 'Migration de test isolée', 'Migración de prueba aislada', 'Migração de teste isolada', 'ترحيل تجريبي معزول', 'Uhamishaji wa Majaribio', 'Sɔhwɛ Data Nsesae', 'Isolierte Testmigration', 'आइसोलेटेड टेस्ट माइग्रेशन', '隔离沙盒测试迁移'],
  ['Verified Backup Checkpoint', 'Point de sauvegarde vérifié', 'Copia de seguridad verificada', 'Backup verificado pré-migração', 'نقطة نسخ احتياطي موثقة', 'Hifadhi Nakala Iliyothibitishwa', 'Data Kora Nnyinaso a Wɔagye Atom', 'Verifizierter Sicherungspunkt', 'सत्यापित बैकअप चेकपॉइंट', '已验证备份检查点'],
  ['Financial Reconciliation', 'Réconciliation financière', 'Conciliación financiera', 'Reconciliação financeira', 'المطابقة المالية', 'Upatanisho wa Fedha', 'Sika Nkontaabu Ntoho', 'Finanzabgleich', 'वित्तीय मिलान', '财务对账'],
  ['Institutional Cutover', 'Basculement institutionnel', 'Transición institucional', 'Virada institucional', 'التحول المؤسسي النهائي', 'Mpito wa Taasisi', 'Asoɛe Nsesae Wie', 'Institutionelle Umstellung', 'संस्थागत कटओवर', '机构正式切换'],
  ['Completion Certificate', 'Certificat d’achèvement', 'Certificado de finalización', 'Certificado de conclusão', 'شهادة إتمام الترحيل', 'Cheti cha Kukamilika', 'Awiei Abasobɔde Krataa', 'Abschlusszertifikat', 'पूर्णता प्रमाणपत्र', '迁移完成证书'],
  ['NHIA Health Insurance & E-Claims', 'Assurance maladie NHIA et demandes électroniques', 'Seguro médico NHIA y reclamos electrónicos', 'Seguro saúde NHIA e sinistros eletrônicos', 'التأمين الصحي الوطني والمطالبات الإلكترونية', 'Bima ya Afya ya NHIA na Madai ya Kielektroniki', 'NHIA Akwahosan Bima ne Akatua Nkrataa', 'NHIA Krankenversicherung & E-Abrechnung', 'एनएचआईए स्वास्थ्य बीमा और ई-क्लेम्स', '医保理赔与电子申报中心'],
  ['Online Meetings, Documents & Facility Hub', 'Réunions en ligne, documents et gestion des locaux', 'Reuniones en línea, documentos e instalaciones', 'Reuniões online, documentos e instalações', 'الاجتماعات والوثائق وإدارة المرافق', 'Mikutano Mtandaoni, Nyaraka na Usimamizi wa Majengo', 'Intanɛt Nhyiam, Nkrataa ne Adan Hwɛ', 'Online-Meetings, Dokumente & Facility', 'ऑनलाइन मीटिंग्स, दस्तावेज़ और सुविधा प्रबंधन', '在线会议、文档与后勤中心'],
  ['Patient Self-Service Portal', 'Portail libre-service patient', 'Portal de autoservicio para pacientes', 'Portal de autoatendimento do paciente', 'بوابة الخدمة الذاتية للمرضى', 'Lango la Huduma Binafsi la Mgonjwa', 'Ɔyarefo Ankasa Nnwuma Beae', 'Patienten-Self-Service-Portal', 'मरीज़ स्वयं-सेवा पोर्टल', '患者自助服务门户'],
  ['Telemedicine Video Clinic & GIS Facility Maps', 'Clinique vidéo de télémédecine et cartes GIS', 'Clínica de telemedicina y mapas GIS', 'Clínica de telemedicina e mapas GIS', 'الطب عن بُعد وخرائط المرافق الجغرافية', 'Kliniki ya Video ya Telemedicine na Ramani za GIS', 'Video Ayaresa ne GIS Asase Mfonini', 'Telemedizin-Videoklinik & GIS-Karten', 'टेलीमेडिसिन वीडियो क्लिनिक और GIS मानचित्र', '远程医疗视频诊所与 GIS 地图'],
  ['Developer Control Center & Live Diagnostics', 'Centre de contrôle développeur et diagnostics en direct', 'Centro de control del desarrollador y diagnósticos', 'Centro de controle do desenvolvedor e diagnósticos', 'مركز تحكم المطور والتشخيص المباشر', 'Kituo cha Udhibiti wa Msanidi Programu na Uchunguzi', 'Nhyehyɛe Yɛfo Tumi Beae ne Nhwehwɛmu', 'Entwickler-Kontrollzentrum & Live-Diagnose', 'डेवलपर नियंत्रण केंद्र और लाइव डायग्नोस्टिक्स', '开发者控制中心与实时诊断'],
];

const LANG_ORDER = ['en', 'fr', 'es', 'pt', 'ar', 'sw', 'tw', 'de', 'hi', 'zh'];

/**
 * Builds normalized lookup maps: { [langCode]: Map<normalizedEnglishLower, targetString> }
 * Merges BOTH TRANSLATIONS from translations.js AND PHRASE_MATRIX above.
 */
function buildPhraseLookup() {
  const maps = {};
  for (const code of LANG_ORDER) {
    if (code === 'en') continue;
    maps[code] = new Map();
  }

  // 1. Merge every English->Target translation already defined in TRANSLATIONS
  const enDict = TRANSLATIONS.en || {};
  for (const [key, enVal] of Object.entries(enDict)) {
    if (typeof enVal !== 'string' || enVal.trim().length < 2) continue;
    const norm = enVal.replace(/\s+/g, ' ').trim().toLowerCase();
    for (const code of LANG_ORDER) {
      if (code === 'en') continue;
      const targetVal = TRANSLATIONS[code]?.[key];
      if (typeof targetVal === 'string' && targetVal.trim()) {
        maps[code].set(norm, targetVal.trim());
      }
    }
  }

  // 2. Merge curated PHRASE_MATRIX (overrides/augments with clinical & UI phrases)
  for (const row of PHRASE_MATRIX) {
    const enStr = row[0];
    if (!enStr) continue;
    const norm = enStr.replace(/\s+/g, ' ').trim().toLowerCase();
    for (let i = 1; i < LANG_ORDER.length; i++) {
      const code = LANG_ORDER[i];
      const val = row[i];
      if (val && typeof val === 'string') {
        maps[code].set(norm, val);
      }
    }
  }

  return maps;
}

export const PHRASE_LOOKUP = buildPhraseLookup();
export const PHRASE_CATALOG_COUNT = PHRASE_MATRIX.length;
