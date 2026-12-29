-- ANISHA ONE — MySQL / MariaDB schema
-- 27 core tables from the design + small helper tables (otp_codes, callback_leads,
-- tax_filings, followups, daily_reports, app_content, settings).

CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(40) NOT NULL UNIQUE,
  label VARCHAR(80) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role_id INT NOT NULL,
  perm_key VARCHAR(60) NOT NULL,
  scope VARCHAR(20) NOT NULL DEFAULT 'all',
  UNIQUE KEY uq_role_perm (role_id, perm_key)
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role VARCHAR(20) NOT NULL,
  code VARCHAR(30) UNIQUE,
  name VARCHAR(120) NOT NULL,
  mobile VARCHAR(15),
  email VARCHAR(160),
  password_hash VARCHAR(100),
  totp_secret VARCHAR(64),
  totp_enabled TINYINT(1) DEFAULT 0,
  language VARCHAR(5) DEFAULT 'en',
  status VARCHAR(20) DEFAULT 'active',
  last_login_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  delete_requested_at DATETIME NULL,
  KEY idx_users_mobile (mobile),
  KEY idx_users_role (role)
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id INT PRIMARY KEY,
  city VARCHAR(80),
  district VARCHAR(80),
  state VARCHAR(80),
  pin VARCHAR(10),
  address TEXT,
  dob DATE NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS staff_profiles (
  user_id INT PRIMARY KEY,
  department VARCHAR(80),
  services_handled VARCHAR(255),
  designation VARCHAR(80),
  joined_on DATE NULL
);

CREATE TABLE IF NOT EXISTS service_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL UNIQUE,
  name_en VARCHAR(100) NOT NULL,
  name_hi VARCHAR(100),
  name_or VARCHAR(100),
  icon VARCHAR(60),
  color VARCHAR(10),
  description TEXT,
  show_web TINYINT(1) DEFAULT 1,
  show_app TINYINT(1) DEFAULT 1,
  sort INT DEFAULT 0,
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE IF NOT EXISTS services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name_en VARCHAR(120) NOT NULL,
  name_hi VARCHAR(120),
  name_or VARCHAR(120),
  tagline VARCHAR(255),
  about TEXT,
  eligibility TEXT,
  rate_text VARCHAR(60),
  amount_text VARCHAR(120),
  who_can_apply VARCHAR(255),
  fee DECIMAL(10,2) DEFAULT 0,
  fee_mrp DECIMAL(10,2) DEFAULT 0,
  gst_pct DECIMAL(5,2) DEFAULT 18,
  govt_fee_text VARCHAR(120),
  processing_time VARCHAR(120),
  documents JSON,
  deliverables JSON,
  faqs JSON,
  process_steps JSON,
  compliance_note VARCHAR(255),
  tags VARCHAR(120),
  popular TINYINT(1) DEFAULT 0,
  active TINYINT(1) DEFAULT 1,
  sort INT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_services_cat (category_id)
);

CREATE TABLE IF NOT EXISTS service_fields (
  id INT AUTO_INCREMENT PRIMARY KEY,
  service_id INT NOT NULL,
  field_key VARCHAR(60) NOT NULL,
  label VARCHAR(120) NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'text',
  options JSON,
  required TINYINT(1) DEFAULT 0,
  condition_text VARCHAR(120),
  sort INT DEFAULT 0,
  KEY idx_fields_service (service_id)
);

CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  app_no VARCHAR(30) NOT NULL UNIQUE,
  customer_id INT NOT NULL,
  service_id INT NOT NULL,
  form_data JSON,
  status VARCHAR(40) NOT NULL DEFAULT 'Request Received',
  priority VARCHAR(20) DEFAULT 'Normal',
  assigned_staff_id INT NULL,
  partner_id INT NULL,
  lender_id INT NULL,
  dsa_code_id INT NULL,
  amount DECIMAL(14,2) NULL,
  customer_remark TEXT,
  internal_note TEXT,
  source VARCHAR(20) DEFAULT 'web',
  fee DECIMAL(10,2) DEFAULT 0,
  pending_docs JSON,
  submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  KEY idx_app_customer (customer_id),
  KEY idx_app_staff (assigned_staff_id),
  KEY idx_app_status (status)
);

CREATE TABLE IF NOT EXISTS application_status_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  status VARCHAR(40) NOT NULL,
  remark TEXT,
  internal_note TEXT,
  user_id INT NULL,
  actor VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hist_app (application_id)
);

CREATE TABLE IF NOT EXISTS application_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  staff_id INT NOT NULL,
  assigned_by INT NULL,
  active TINYINT(1) DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_asg_app (application_id)
);

CREATE TABLE IF NOT EXISTS partners (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  type VARCHAR(40) NOT NULL,
  services VARCHAR(255),
  registration VARCHAR(120),
  contact_person VARCHAR(120),
  phone VARCHAR(20),
  email VARCHAR(160),
  active TINYINT(1) DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lenders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partner_id INT NULL,
  name VARCHAR(120) NOT NULL,
  type VARCHAR(20) DEFAULT 'Bank',
  products VARCHAR(255),
  eligibility_rules VARCHAR(255),
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE IF NOT EXISTS dsa_codes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lender_id INT NOT NULL,
  code VARCHAR(40) NOT NULL,
  products VARCHAR(255),
  valid_till DATE NULL,
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE IF NOT EXISTS insurance_policies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  application_id INT NULL,
  policy_type VARCHAR(60),
  insurer VARCHAR(120),
  policy_no VARCHAR(60),
  premium DECIMAL(12,2),
  start_date DATE NULL,
  expiry_date DATE NULL,
  renewal_status VARCHAR(30) DEFAULT 'Scheduled',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS property_listings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) UNIQUE,
  title VARCHAR(160) NOT NULL,
  type VARCHAR(40),
  location VARCHAR(160),
  area_text VARCHAR(60),
  price_text VARCHAR(60) DEFAULT 'On request',
  rera_no VARCHAR(60),
  owner_name VARCHAR(120),
  owner_phone VARCHAR(20),
  photos JSON,
  map_url VARCHAR(255),
  description TEXT,
  leads INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'Active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS appointments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NULL,
  customer_name VARCHAR(120),
  application_id INT NULL,
  type VARCHAR(80),
  scheduled_at DATETIME NOT NULL,
  staff_id INT NULL,
  status VARCHAR(20) DEFAULT 'Requested',
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NULL,
  customer_id INT NOT NULL,
  doc_type VARCHAR(80),
  original_name VARCHAR(255),
  stored_name VARCHAR(255),
  mime VARCHAR(100),
  size INT,
  status VARCHAR(20) DEFAULT 'Uploaded',
  remark VARCHAR(255),
  uploaded_by INT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  KEY idx_doc_app (application_id),
  KEY idx_doc_cust (customer_id)
);

CREATE TABLE IF NOT EXISTS document_access_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  document_id INT NOT NULL,
  user_id INT NULL,
  action VARCHAR(30),
  ip VARCHAR(60),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  receipt_no VARCHAR(30) UNIQUE,
  application_id INT NULL,
  customer_id INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  gst DECIMAL(12,2) DEFAULT 0,
  total DECIMAL(12,2) NOT NULL,
  paid_amount DECIMAL(12,2) DEFAULT 0,
  mode VARCHAR(30),
  status VARCHAR(20) DEFAULT 'Unpaid',
  reference VARCHAR(80),
  paid_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_no VARCHAR(30) UNIQUE,
  payment_id INT NULL,
  application_id INT NULL,
  customer_id INT NOT NULL,
  items JSON,
  total DECIMAL(12,2),
  status VARCHAR(20) DEFAULT 'Issued',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS commissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NULL,
  partner_id INT NULL,
  base_amount DECIMAL(14,2),
  commission DECIMAL(12,2),
  status VARCHAR(20) DEFAULT 'Receivable',
  received_on DATE NULL,
  notes VARCHAR(255),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  audience VARCHAR(60),
  language VARCHAR(5),
  channel VARCHAR(30) DEFAULT 'push',
  type VARCHAR(30) DEFAULT 'announcement',
  title VARCHAR(160),
  body TEXT,
  link VARCHAR(160),
  scheduled_at DATETIME NULL,
  sent_at DATETIME NULL,
  read_at DATETIME NULL,
  status VARCHAR(20) DEFAULT 'sent',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id)
);

CREATE TABLE IF NOT EXISTS consent_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  version VARCHAR(20),
  purpose VARCHAR(160),
  ip VARCHAR(60),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS complaints (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cmp_no VARCHAR(20) UNIQUE,
  customer_id INT NOT NULL,
  application_id INT NULL,
  issue VARCHAR(160),
  details TEXT,
  assigned_to INT NULL,
  status VARCHAR(20) DEFAULT 'Open',
  resolution TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS translations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tkey VARCHAR(80) NOT NULL UNIQUE,
  en TEXT,
  hi TEXT,
  od TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  actor VARCHAR(120),
  action VARCHAR(255),
  entity VARCHAR(40),
  entity_id VARCHAR(40),
  ip VARCHAR(60),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_time (created_at)
);

-- helper tables -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS otp_codes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mobile VARCHAR(15) NOT NULL,
  code_hash VARCHAR(100) NOT NULL,
  attempts INT DEFAULT 0,
  expires_at DATETIME NOT NULL,
  used TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_otp_mobile (mobile)
);

CREATE TABLE IF NOT EXISTS callback_leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120),
  mobile VARCHAR(15),
  service VARCHAR(120),
  city VARCHAR(80),
  source VARCHAR(30) DEFAULT 'website',
  status VARCHAR(20) DEFAULT 'New',
  assigned_to INT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tax_filings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  application_id INT NULL,
  return_type VARCHAR(30),
  period VARCHAR(30),
  due_date DATE NULL,
  status VARCHAR(30) DEFAULT 'Due',
  ack_no VARCHAR(60),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS followups (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  customer_id INT NULL,
  application_id INT NULL,
  note VARCHAR(255),
  kind VARCHAR(20) DEFAULT 'call',
  due_at DATETIME NOT NULL,
  done TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS daily_reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  report_date DATE NOT NULL,
  calls INT DEFAULT 0,
  docs_verified INT DEFAULT 0,
  status_updates INT DEFAULT 0,
  completed INT DEFAULT 0,
  summary TEXT,
  issues TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_content (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ckey VARCHAR(60) NOT NULL UNIQUE,
  title VARCHAR(160),
  screen VARCHAR(60),
  content JSON,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  skey VARCHAR(60) PRIMARY KEY,
  svalue TEXT
);

CREATE TABLE IF NOT EXISTS staff_applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  mobile VARCHAR(15) NOT NULL,
  email VARCHAR(160),
  city VARCHAR(80),
  position VARCHAR(80),
  qualification VARCHAR(120),
  experience VARCHAR(60),
  message TEXT,
  status VARCHAR(20) DEFAULT 'New',
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS staff_leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lead_no VARCHAR(20) UNIQUE,
  staff_id INT NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  mobile VARCHAR(15) NOT NULL,
  city VARCHAR(80),
  service_id INT NULL,
  amount DECIMAL(14,2) NULL,
  notes TEXT,
  status VARCHAR(20) DEFAULT 'Pending',
  admin_remark VARCHAR(255),
  incentive DECIMAL(12,2) DEFAULT 0,
  incentive_status VARCHAR(20) DEFAULT 'Not set',
  application_id INT NULL,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_lead_staff (staff_id)
);

CREATE TABLE IF NOT EXISTS staff_lead_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  doc_type VARCHAR(80),
  original_name VARCHAR(255),
  stored_name VARCHAR(255),
  mime VARCHAR(100),
  size INT,
  uploaded_by INT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  KEY idx_ldoc_lead (lead_id)
);
