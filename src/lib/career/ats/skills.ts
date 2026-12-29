export type SkillKind = "hard" | "tool" | "soft" | "credential";

export interface Skill {
  name: string;
  kind: SkillKind;
  /** Patterns that count as this skill, matched case-insensitively. */
  aliases: string[];
  /** Overrides alias matching for words that are also ordinary English. */
  patterns?: RegExp[];
}

/**
 * Compact notation: "Name|alias|alias". The name itself is always an alias.
 */
function define(kind: SkillKind, rows: string[]): Skill[] {
  return rows.map((row) => {
    const [name, ...rest] = row.split("|");
    return { name, kind, aliases: [name, ...rest] };
  });
}

const AMBIGUOUS: Skill[] = [
  {
    name: "Go",
    kind: "hard",
    aliases: ["Golang"],
    patterns: [/\bgolang\b/gi, /(?<=[,/(|:•]\s?)Go(?=\s?[,/)|•]|$)/gm, /\bGo(?=\s?[,/]\s?(?:Rust|Python|Java|C\+\+|Kubernetes))/g],
  },
  {
    name: "R",
    kind: "hard",
    aliases: ["R programming", "RStudio"],
    patterns: [/\br programming\b|\brstudio\b/gi, /(?<=[,/(|:•]\s?)R(?=\s?[,/)|•]|$)/gm],
  },
  {
    name: "Excel",
    kind: "tool",
    aliases: ["Microsoft Excel", "MS Excel", "Advanced Excel"],
    patterns: [/\b(?:microsoft|ms|advanced) excel\b/gi, /\bExcel\b(?!\s+(?:in|at)\b)/g],
  },
  {
    name: "Express",
    kind: "tool",
    aliases: ["Express.js", "ExpressJS"],
    patterns: [/\bexpress(?:\.js|js)\b/gi, /\bExpress\b(?!\s+(?:ideas|your|our|their))/g],
  },
  {
    name: "Spring",
    kind: "tool",
    aliases: ["Spring Boot", "Spring Framework"],
    patterns: [/\bspring ?(?:boot|framework|mvc)\b/gi, /(?<=[,/(|:•]\s?)Spring(?=\s?[,/)|•]|$)/gm],
  },
];

export const SKILLS: Skill[] = [
  ...AMBIGUOUS,

  // Programming and web
  ...define("hard", [
    "JavaScript|JS|ECMAScript|ES6", "TypeScript", "Python", "Java", "C++|CPP", "C#|C Sharp", "PHP", "Ruby",
    "Rust", "Swift", "Kotlin", "Scala", "Dart", "SQL", "HTML|HTML5", "CSS|CSS3", "Bash|Shell scripting|Shell script",
    "REST APIs|REST API|RESTful|RESTful APIs", "GraphQL", "gRPC", "Microservices|Microservice architecture",
    "System Design|Distributed Systems", "Data Structures|Data Structures and Algorithms|DSA|Algorithms",
    "Object-Oriented Programming|OOP|OOPs|Object Oriented", "API Design|API Development",
    "Unit Testing|Unit Tests", "Integration Testing", "Test Automation|Automation Testing|Automated Testing",
    "Test-Driven Development|TDD", "Performance Optimization|Performance Optimisation|Performance Tuning",
    "Responsive Design|Responsive Web Design", "Web Accessibility|Accessibility|WCAG|a11y",
    "Server-Side Rendering|SSR", "Authentication|OAuth|JWT|SSO", "Security|Application Security|OWASP",
    "Mobile Development|Mobile App Development", "Manual Testing", "Quality Assurance|QA",
    "Caching", "Message Queues|Event-Driven Architecture", "Debugging|Troubleshooting",
  ]),
  ...define("tool", [
    "React|React.js|ReactJS", "Next.js|NextJS", "Vue|Vue.js|VueJS", "Angular|AngularJS", "Svelte|SvelteKit",
    "Node.js|NodeJS|Node", "NestJS|Nest.js", "Django", "Flask", "FastAPI", "Ruby on Rails|Rails", "Laravel",
    ".NET|ASP.NET|.NET Core|dotnet", "Hibernate", "Tailwind CSS|Tailwind|TailwindCSS", "Bootstrap", "Sass|SCSS",
    "Redux", "Vite", "Webpack", "React Native", "Flutter", "Android", "iOS", "jQuery",
    "Jest", "Vitest", "Cypress", "Playwright", "Selenium", "JUnit", "PyTest", "Postman", "Appium", "JMeter",
    "Git", "GitHub", "GitLab", "Bitbucket", "Jira", "Confluence",
    "PostgreSQL|Postgres", "MySQL", "MongoDB|Mongo", "Redis", "SQLite", "Oracle", "SQL Server|MSSQL",
    "DynamoDB", "Cassandra", "Elasticsearch|OpenSearch", "Firebase", "Supabase", "Prisma",
    "Kafka|Apache Kafka", "RabbitMQ", "Nginx", "Linux|Unix",
  ]),

  // Cloud and DevOps
  ...define("tool", [
    "AWS|Amazon Web Services", "Azure|Microsoft Azure", "Google Cloud|GCP|Google Cloud Platform",
    "Docker", "Kubernetes|K8s", "Terraform", "Ansible", "Jenkins", "GitHub Actions", "GitLab CI",
    "Helm", "Prometheus", "Grafana", "Datadog", "Splunk", "CloudFormation", "Vercel", "Netlify",
  ]),
  ...define("hard", [
    "CI/CD|Continuous Integration|Continuous Delivery|Continuous Deployment",
    "Infrastructure as Code|IaC", "Serverless", "Monitoring|Observability", "Site Reliability|SRE",
    "Networking|TCP/IP", "Incident Response|Incident Management", "DevOps",
    "Penetration Testing|Pentesting", "Vulnerability Assessment|Vulnerability Management",
    "SIEM", "Identity and Access Management|IAM",
  ]),

  // Data and AI
  ...define("hard", [
    "Machine Learning|ML", "Deep Learning", "Natural Language Processing|NLP", "Computer Vision",
    "Large Language Models|LLM|LLMs|Generative AI|GenAI", "Prompt Engineering",
    "Retrieval Augmented Generation|RAG", "Data Analysis|Data Analytics|Analytics",
    "Data Visualization|Data Visualisation|Dashboards|Dashboarding", "Statistics|Statistical Analysis",
    "A/B Testing|Experimentation", "Data Modeling|Data Modelling", "ETL|ELT|Data Pipelines|Data Pipeline",
    "Data Warehousing|Data Warehouse", "Feature Engineering", "MLOps", "Forecasting", "Business Intelligence|BI",
    "Data Cleaning|Data Wrangling", "Predictive Modeling|Predictive Modelling", "Reporting",
  ]),
  ...define("tool", [
    "Pandas", "NumPy", "scikit-learn|sklearn", "TensorFlow", "PyTorch", "Keras", "Spark|Apache Spark|PySpark",
    "Hadoop", "Airflow|Apache Airflow", "dbt", "Snowflake", "BigQuery", "Redshift", "Databricks",
    "Tableau", "Power BI|PowerBI", "Looker", "Jupyter", "SAS", "SPSS", "MATLAB", "LangChain", "Hugging Face",
    "Matplotlib", "Google Sheets",
  ]),

  // Design
  ...define("tool", [
    "Figma", "Sketch", "Adobe XD", "Photoshop|Adobe Photoshop", "Illustrator|Adobe Illustrator",
    "InDesign", "After Effects", "Premiere Pro", "Canva", "Framer", "Webflow", "Blender", "Miro",
  ]),
  ...define("hard", [
    "UI Design|User Interface Design", "UX Design|User Experience Design|User Experience", "User Research",
    "Wireframing|Wireframes", "Prototyping|Prototypes", "Usability Testing", "Design Systems|Design System",
    "Interaction Design", "Visual Design", "Information Architecture", "Typography", "Branding|Brand Identity",
    "Motion Design|Motion Graphics", "Graphic Design", "Video Editing",
  ]),

  // Product and delivery
  ...define("hard", [
    "Product Management", "Product Strategy", "Roadmapping|Product Roadmap|Roadmap",
    "Requirements Gathering|Requirement Analysis", "User Stories", "Backlog Management|Backlog Grooming",
    "Agile|Agile Methodology", "Scrum", "Kanban", "Project Management", "Program Management",
    "Stakeholder Management", "Risk Management", "Go-to-Market|GTM", "Market Research",
    "Competitive Analysis", "Process Improvement", "Change Management", "Budgeting|Budget Management",
    "Vendor Management", "Business Analysis", "KPIs|OKRs", "SDLC|Software Development Life Cycle",
  ]),

  // Marketing and content
  ...define("hard", [
    "SEO|Search Engine Optimization|Search Engine Optimisation", "SEM|Search Engine Marketing",
    "PPC|Paid Search|Paid Media|Performance Marketing", "Content Marketing", "Content Strategy",
    "Social Media Marketing|Social Media", "Email Marketing", "Marketing Automation",
    "Demand Generation", "Lead Generation", "Conversion Rate Optimization|CRO", "Copywriting",
    "Brand Management", "Campaign Management", "Digital Marketing", "Influencer Marketing",
    "Public Relations|PR", "Event Management",
  ]),
  ...define("tool", [
    "Google Analytics|GA4", "Google Ads|AdWords", "Meta Ads|Facebook Ads", "HubSpot", "Salesforce",
    "Mailchimp", "Marketo", "SEMrush", "Ahrefs", "WordPress", "Google Tag Manager", "Hootsuite", "Zoho",
  ]),

  // Sales and customer
  ...define("hard", [
    "B2B Sales|B2B", "B2C|Retail Sales", "Account Management|Key Account Management",
    "Business Development", "Cold Calling|Cold Outreach|Prospecting", "Pipeline Management",
    "Negotiation", "Closing Deals", "CRM|Customer Relationship Management", "Solution Selling|Consultative Selling",
    "Customer Success", "Customer Service|Customer Support", "Client Relations|Client Management",
    "Onboarding", "Retention|Churn Reduction", "Upselling|Cross-selling", "Sales Forecasting",
    "Ticketing|Help Desk|Helpdesk", "SLA|Service Level Agreements", "Escalation Management",
  ]),
  ...define("tool", ["Zendesk", "Freshdesk", "Intercom", "ServiceNow", "Outreach", "LinkedIn Sales Navigator"]),

  // Finance and accounting
  ...define("hard", [
    "Financial Analysis", "Financial Modeling|Financial Modelling", "Financial Reporting",
    "Accounting", "Bookkeeping", "Accounts Payable", "Accounts Receivable", "General Ledger",
    "Reconciliation|Bank Reconciliation", "Month-End Close", "Auditing|Audit|Internal Audit",
    "Taxation|Tax Preparation|Direct Tax|Indirect Tax", "GST", "TDS", "GAAP", "IFRS",
    "Variance Analysis", "FP&A|Financial Planning and Analysis", "Valuation", "Cash Flow Management",
    "Payroll", "Compliance|Regulatory Compliance", "Investment Analysis", "Credit Analysis",
  ]),
  ...define("tool", ["Tally|Tally ERP|TallyPrime", "QuickBooks", "Xero", "SAP", "NetSuite", "Oracle Financials"]),

  // People and operations
  ...define("hard", [
    "Recruitment|Recruiting|Talent Acquisition", "Sourcing|Candidate Sourcing", "Interviewing",
    "Employee Engagement", "Employee Relations", "Performance Management", "HR Policies|HR Operations",
    "Compensation and Benefits|Compensation & Benefits", "Training and Development|Learning and Development",
    "HRIS", "Labor Law|Labour Law|Employment Law", "Supply Chain|Supply Chain Management",
    "Logistics", "Inventory Management|Inventory Control", "Procurement|Purchasing",
    "Warehouse Management", "Demand Planning", "Quality Control", "Six Sigma", "Lean Manufacturing|Lean Management",
    "Operations Management", "Production Planning", "Health and Safety|EHS", "Data Entry",
  ]),
  ...define("tool", ["Workday", "SAP SuccessFactors", "BambooHR", "Naukri", "LinkedIn Recruiter", "Greenhouse", "Lever", "ERP", "Microsoft Office|MS Office|Office 365", "PowerPoint"]),

  // Healthcare and education
  ...define("hard", [
    "Patient Care", "Clinical Documentation", "Medication Administration", "Vital Signs",
    "Infection Control", "Care Planning", "Electronic Health Records|EHR|EMR", "HIPAA",
    "Medical Coding", "Medical Billing", "Clinical Research", "Pharmacovigilance", "Triage",
    "Patient Education", "Curriculum Development|Curriculum Design", "Lesson Planning",
    "Classroom Management", "Student Assessment", "Instructional Design", "E-Learning",
  ]),

  // Core engineering
  ...define("tool", ["AutoCAD", "SolidWorks", "CATIA", "ANSYS", "Revit", "STAAD Pro|STAAD.Pro", "Primavera", "MS Project|Microsoft Project", "PLC", "SCADA"]),
  ...define("hard", [
    "CAD", "GD&T", "Finite Element Analysis|FEA", "Thermodynamics", "Manufacturing Processes",
    "Structural Analysis", "Site Supervision", "Quantity Surveying|Estimation", "Circuit Design",
    "Embedded Systems", "PCB Design", "VLSI", "IoT|Internet of Things",
  ]),

  // Credentials
  ...define("credential", [
    "PMP", "CSM|Certified ScrumMaster", "AWS Certified|AWS Certification", "CKA", "CISSP", "CEH",
    "CompTIA Security+|Security+", "CCNA", "CPA", "CFA", "Chartered Accountant|CA Final", "ACCA", "CMA",
    "SHRM", "Six Sigma Green Belt|Green Belt", "Six Sigma Black Belt|Black Belt", "ITIL",
    "Registered Nurse|RN", "BLS", "ACLS", "Google Analytics Certification", "HubSpot Certification",
  ]),

  // Working style
  ...define("soft", [
    "Communication|Communication Skills", "Leadership|Team Leadership", "Teamwork|Collaboration|Team Player",
    "Problem Solving|Problem-Solving", "Analytical Thinking|Analytical Skills|Critical Thinking",
    "Time Management|Prioritization|Prioritisation", "Mentoring|Coaching", "Adaptability",
    "Attention to Detail|Detail-Oriented|Detail Oriented", "Cross-functional Collaboration|Cross-functional",
    "Presentation Skills|Presentations", "Decision Making|Decision-Making", "Ownership", "Creativity",
    "Conflict Resolution", "Interpersonal Skills", "Organizational Skills|Organisational Skills",
  ]),
];
