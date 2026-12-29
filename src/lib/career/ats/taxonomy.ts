export interface Role {
  id: string;
  title: string;
  /** Skills a posting for this role almost always asks for. */
  core: string[];
  /** Skills that strengthen an application but are often optional. */
  plus: string[];
}

export interface Field {
  id: string;
  name: string;
  roles: Role[];
}

const role = (id: string, title: string, core: string, plus: string): Role => ({
  id,
  title,
  core: core.split(", "),
  plus: plus.split(", "),
});

/** Skill names here must exist in SKILLS (a unit test enforces this). */
export const FIELDS: Field[] = [
  {
    id: "software",
    name: "Software engineering",
    roles: [
      role("frontend", "Frontend Developer", "JavaScript, TypeScript, React, HTML, CSS, Git, REST APIs, Responsive Design", "Next.js, Tailwind CSS, Redux, Jest, Web Accessibility, Performance Optimization, Vite, Figma"),
      role("backend", "Backend Developer", "REST APIs, SQL, Git, Data Structures, Microservices, Unit Testing, API Design", "Node.js, Python, Java, PostgreSQL, MongoDB, Redis, Docker, AWS, System Design, Kafka"),
      role("fullstack", "Full Stack Developer", "JavaScript, TypeScript, React, Node.js, REST APIs, SQL, Git, HTML, CSS", "Next.js, MongoDB, PostgreSQL, Docker, AWS, CI/CD, GraphQL, Unit Testing"),
      role("mobile", "Mobile App Developer", "Mobile Development, Git, REST APIs, Android, iOS", "React Native, Flutter, Kotlin, Swift, Dart, Firebase, Unit Testing"),
      role("java", "Java Developer", "Java, Spring, SQL, REST APIs, Microservices, Git, Object-Oriented Programming", "Hibernate, JUnit, Docker, Kafka, AWS, CI/CD, System Design"),
      role("python", "Python Developer", "Python, SQL, REST APIs, Git, Object-Oriented Programming, Unit Testing", "Django, FastAPI, Flask, PostgreSQL, Docker, AWS, Redis, Pandas"),
      role("qa", "QA Engineer", "Quality Assurance, Manual Testing, Test Automation, Selenium, Jira, SDLC", "Cypress, Playwright, Postman, JMeter, Java, Python, CI/CD, Appium, Agile"),
    ],
  },
  {
    id: "data",
    name: "Data and AI",
    roles: [
      role("data-analyst", "Data Analyst", "SQL, Excel, Data Analysis, Data Visualization, Reporting, Statistics", "Power BI, Tableau, Python, Pandas, Data Cleaning, A/B Testing, Business Intelligence, Communication"),
      role("data-scientist", "Data Scientist", "Python, SQL, Machine Learning, Statistics, Data Analysis, Pandas, scikit-learn", "Deep Learning, TensorFlow, PyTorch, A/B Testing, Feature Engineering, Spark, Predictive Modeling"),
      role("data-engineer", "Data Engineer", "Python, SQL, ETL, Data Warehousing, Data Modeling, Spark", "Airflow, Kafka, Snowflake, BigQuery, Databricks, dbt, AWS, Docker"),
      role("ml-engineer", "Machine Learning Engineer", "Python, Machine Learning, Deep Learning, PyTorch, MLOps, Docker", "TensorFlow, Large Language Models, Natural Language Processing, Computer Vision, Kubernetes, AWS"),
      role("ai-engineer", "AI Engineer", "Python, Large Language Models, Prompt Engineering, REST APIs, Retrieval Augmented Generation", "LangChain, Hugging Face, TypeScript, Docker, AWS, FastAPI, Machine Learning"),
      role("business-analyst", "Business Analyst", "Business Analysis, Requirements Gathering, SQL, Excel, Stakeholder Management, User Stories", "Power BI, Tableau, Jira, Agile, Process Improvement, Data Analysis, Communication"),
    ],
  },
  {
    id: "cloud",
    name: "Cloud, DevOps and security",
    roles: [
      role("devops", "DevOps Engineer", "CI/CD, Docker, Kubernetes, Linux, AWS, Git, Infrastructure as Code", "Terraform, Ansible, Jenkins, Prometheus, Grafana, Bash, Python, Monitoring"),
      role("cloud", "Cloud Engineer", "AWS, Linux, Networking, Infrastructure as Code, Monitoring, Security", "Azure, Google Cloud, Terraform, Docker, Kubernetes, Serverless, Python, AWS Certified"),
      role("sre", "Site Reliability Engineer", "Site Reliability, Linux, Monitoring, Incident Response, Kubernetes, Python", "Prometheus, Grafana, Terraform, Go, CI/CD, System Design, Bash"),
      role("security", "Security Analyst", "Security, Vulnerability Assessment, Incident Response, SIEM, Networking", "Splunk, Penetration Testing, Linux, Python, Identity and Access Management, CompTIA Security+, CEH"),
      role("sysadmin", "System Administrator", "Linux, Networking, Debugging, Monitoring, Security", "Bash, Ansible, AWS, Azure, ServiceNow, ITIL, CCNA"),
    ],
  },
  {
    id: "design",
    name: "Design",
    roles: [
      role("ux", "UI/UX Designer", "Figma, UI Design, UX Design, Wireframing, Prototyping, User Research", "Design Systems, Usability Testing, Interaction Design, Information Architecture, Web Accessibility, HTML, CSS"),
      role("product-designer", "Product Designer", "Figma, UX Design, Prototyping, User Research, Design Systems, Interaction Design", "Usability Testing, Visual Design, A/B Testing, Cross-functional Collaboration, Framer"),
      role("graphic", "Graphic Designer", "Graphic Design, Photoshop, Illustrator, Typography, Branding", "InDesign, Canva, Figma, Motion Design, After Effects, Visual Design"),
      role("video", "Video Editor", "Video Editing, Premiere Pro, After Effects, Motion Design", "Photoshop, Illustrator, Canva, Content Strategy, Social Media Marketing"),
    ],
  },
  {
    id: "product",
    name: "Product and project",
    roles: [
      role("pm", "Product Manager", "Product Management, Product Strategy, Roadmapping, Stakeholder Management, User Research, Agile", "A/B Testing, SQL, Data Analysis, Go-to-Market, KPIs, User Stories, Jira, Market Research"),
      role("project", "Project Manager", "Project Management, Stakeholder Management, Risk Management, Budgeting, Agile, Communication", "PMP, Scrum, Jira, MS Project, Vendor Management, Change Management, Leadership"),
      role("scrum", "Scrum Master", "Scrum, Agile, Kanban, Jira, Mentoring, Backlog Management", "CSM, Confluence, Conflict Resolution, Stakeholder Management, Process Improvement"),
    ],
  },
  {
    id: "marketing",
    name: "Marketing and content",
    roles: [
      role("digital", "Digital Marketing Specialist", "Digital Marketing, SEO, Google Analytics, Social Media Marketing, Campaign Management, Content Marketing", "Google Ads, Meta Ads, Email Marketing, PPC, Conversion Rate Optimization, HubSpot, A/B Testing"),
      role("seo", "SEO Specialist", "SEO, Google Analytics, Content Strategy, Market Research", "SEMrush, Ahrefs, WordPress, Google Tag Manager, Copywriting, HTML"),
      role("content", "Content Writer", "Copywriting, Content Marketing, Content Strategy, SEO", "WordPress, Social Media Marketing, Email Marketing, Google Analytics, Canva"),
      role("marketing-manager", "Marketing Manager", "Campaign Management, Digital Marketing, Brand Management, Budgeting, Demand Generation, Leadership", "Marketing Automation, HubSpot, Salesforce, Go-to-Market, Market Research, KPIs"),
      role("social", "Social Media Manager", "Social Media Marketing, Content Strategy, Copywriting, Campaign Management", "Canva, Hootsuite, Meta Ads, Influencer Marketing, Google Analytics, Video Editing"),
    ],
  },
  {
    id: "sales",
    name: "Sales and customer success",
    roles: [
      role("sales-exec", "Sales Executive", "B2B Sales, Lead Generation, Cold Calling, Negotiation, CRM, Communication", "Salesforce, HubSpot, Pipeline Management, Closing Deals, Business Development, Upselling"),
      role("bdm", "Business Development Manager", "Business Development, Lead Generation, Negotiation, Pipeline Management, Account Management", "Market Research, Salesforce, Go-to-Market, Sales Forecasting, Leadership, Solution Selling"),
      role("csm", "Customer Success Manager", "Customer Success, Account Management, Onboarding, Retention, Client Relations", "Salesforce, HubSpot, Upselling, Data Analysis, Zendesk, Cross-functional Collaboration"),
      role("support", "Customer Support Executive", "Customer Service, Ticketing, Communication, Problem Solving, CRM", "Zendesk, Freshdesk, SLA, Escalation Management, Intercom, Microsoft Office"),
    ],
  },
  {
    id: "finance",
    name: "Finance and accounting",
    roles: [
      role("accountant", "Accountant", "Accounting, General Ledger, Reconciliation, Accounts Payable, Accounts Receivable, Excel", "Tally, GST, TDS, Financial Reporting, Month-End Close, QuickBooks, SAP, GAAP"),
      role("fin-analyst", "Financial Analyst", "Financial Analysis, Financial Modeling, Excel, Forecasting, Reporting, Variance Analysis", "Valuation, FP&A, Power BI, SQL, SAP, CFA, Budgeting"),
      role("auditor", "Auditor", "Auditing, Accounting, Compliance, Risk Management, Financial Reporting", "IFRS, GAAP, Excel, SAP, Taxation, Chartered Accountant, CPA"),
    ],
  },
  {
    id: "people",
    name: "Human resources",
    roles: [
      role("recruiter", "Recruiter", "Recruitment, Sourcing, Interviewing, Onboarding, Communication", "LinkedIn Recruiter, Naukri, Greenhouse, Lever, HRIS, Stakeholder Management, Negotiation"),
      role("hr-generalist", "HR Generalist", "HR Policies, Employee Engagement, Employee Relations, Onboarding, Payroll, Compliance", "HRIS, Workday, Performance Management, Labor Law, Training and Development, SHRM, Excel"),
      role("hr-manager", "HR Manager", "Performance Management, Employee Relations, Recruitment, HR Policies, Leadership", "Compensation and Benefits, Change Management, Workday, SAP SuccessFactors, Labor Law, Budgeting"),
    ],
  },
  {
    id: "operations",
    name: "Operations and supply chain",
    roles: [
      role("ops-manager", "Operations Manager", "Operations Management, Process Improvement, Budgeting, Vendor Management, Leadership, KPIs", "Six Sigma, Lean Manufacturing, ERP, Excel, Quality Control, Stakeholder Management"),
      role("supply-chain", "Supply Chain Analyst", "Supply Chain, Inventory Management, Demand Planning, Excel, Data Analysis", "SAP, ERP, Logistics, Procurement, Forecasting, Power BI, SQL"),
      role("procurement", "Procurement Specialist", "Procurement, Vendor Management, Negotiation, Excel", "SAP, ERP, Supply Chain, Budgeting, Compliance, Inventory Management"),
    ],
  },
  {
    id: "healthcare",
    name: "Healthcare",
    roles: [
      role("nurse", "Registered Nurse", "Patient Care, Medication Administration, Vital Signs, Infection Control, Clinical Documentation, Registered Nurse", "Electronic Health Records, Triage, Care Planning, Patient Education, BLS, ACLS, HIPAA"),
      role("medical-coder", "Medical Coder", "Medical Coding, Medical Billing, HIPAA, Electronic Health Records, Attention to Detail", "Compliance, Clinical Documentation, Data Entry, Excel"),
      role("clinical-research", "Clinical Research Associate", "Clinical Research, Clinical Documentation, Compliance, Attention to Detail", "Pharmacovigilance, Data Entry, Reporting, Communication, Excel"),
    ],
  },
  {
    id: "education",
    name: "Education and training",
    roles: [
      role("teacher", "Teacher", "Lesson Planning, Classroom Management, Student Assessment, Curriculum Development, Communication", "E-Learning, Instructional Design, Mentoring, Microsoft Office, Google Sheets"),
      role("instructional", "Instructional Designer", "Instructional Design, E-Learning, Curriculum Development, Training and Development", "Canva, Video Editing, Project Management, Stakeholder Management, User Research"),
    ],
  },
  {
    id: "core",
    name: "Mechanical, civil and electrical",
    roles: [
      role("mechanical", "Mechanical Engineer", "CAD, AutoCAD, SolidWorks, Manufacturing Processes, GD&T", "CATIA, ANSYS, Finite Element Analysis, Thermodynamics, Quality Control, Six Sigma"),
      role("civil", "Civil Engineer", "AutoCAD, Site Supervision, Quantity Surveying, Project Management, Health and Safety", "Revit, STAAD Pro, Primavera, MS Project, Structural Analysis, Quality Control"),
      role("electrical", "Electrical and Electronics Engineer", "Circuit Design, Embedded Systems, MATLAB, Debugging", "PCB Design, PLC, SCADA, VLSI, IoT, C++, AutoCAD"),
    ],
  },
];

export function findRole(roleId: string): { field: Field; role: Role } | null {
  for (const field of FIELDS) {
    const match = field.roles.find((r) => r.id === roleId);
    if (match) return { field, role: match };
  }
  return null;
}

const GENERIC_TITLE_WORDS = new Set(["senior", "junior", "lead", "principal", "staff", "associate", "intern", "trainee", "the", "and", "of"]);

export function titleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/front[\s-]end/g, "frontend")
    .replace(/back[\s-]end/g, "backend")
    .replace(/full[\s-]stack/g, "fullstack")
    .replace(/\bdeveloper\b/g, "engineer")
    .replace(/\bprogrammer\b/g, "engineer")
    .replace(/\bsr\.?\b/g, "senior")
    .replace(/\bjr\.?\b/g, "junior")
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t && !GENERIC_TITLE_WORDS.has(t));
}

/** Closest known role for a typed job title, preferring the chosen field. */
export function matchRole(title: string, fieldId?: string): Role | null {
  const wanted = new Set(titleTokens(title));
  if (!wanted.size) return null;
  let best: { role: Role; score: number } | null = null;
  for (const field of FIELDS) {
    for (const candidate of field.roles) {
      const tokens = new Set(titleTokens(candidate.title));
      const shared = [...wanted].filter((t) => tokens.has(t)).length;
      if (!shared) continue;
      const score = shared / (wanted.size + tokens.size - shared) + (field.id === fieldId ? 0.15 : 0);
      if (!best || score > best.score) best = { role: candidate, score };
    }
  }
  // A single shared generic word such as "engineer" is not a real match.
  return best && best.score >= 0.4 ? best.role : null;
}
