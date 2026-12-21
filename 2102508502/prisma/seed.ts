import { PrismaClient, Role, TicketCategory, TicketPriority, TicketStatus } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

const departments = [
  ["Applied Computing", "Computing, software engineering, data science and emerging technology."],
  ["Business and Management", "Business administration, finance, marketing and entrepreneurship."],
  ["Engineering", "Mechanical, electrical, civil and sustainable engineering."],
  ["Health Sciences", "Public health, life sciences and community wellbeing."],
  ["Humanities and Social Sciences", "Communication, psychology, economics and society."],
  ["Natural Sciences", "Biology, chemistry, mathematics and environmental science."],
] as const;

const faqEntries = [
  ["How do I apply for undergraduate admission?", "Submit the online application, academic transcripts, identity documents and the application fee before the published deadline.", "Admissions"],
  ["When does the application period open?", "Applications for the next academic year normally open in October. Check the admissions office for the current cycle dates.", "Admissions"],
  ["Can I apply before my final results are available?", "Yes. Applicants may submit predicted or interim results and provide final transcripts when issued.", "Admissions"],
  ["How can I check my application status?", "Sign in to the applicant portal with the email address used on your application, or contact Admissions.", "Admissions"],
  ["What are the general undergraduate entry requirements?", "Applicants need a recognised secondary qualification and must meet the subject requirements of their chosen program.", "Admissions"],
  ["Can I transfer credits from another college?", "Transfer credit is reviewed program by program after official transcripts and course descriptions are received.", "Admissions"],
  ["What is the annual tuition for undergraduate programs?", "Annual tuition varies by program. The current indicative fees are listed in the Programs and Fees section; confirm the final amount with Student Accounts.", "Fees"],
  ["Can tuition be paid in instalments?", "Eligible students may request a term-based payment plan from Student Accounts before the payment deadline.", "Fees"],
  ["How do I pay my fees?", "Use the secure student billing portal or the payment methods listed on your invoice. Include your student number as the payment reference.", "Fees"],
  ["Where can I see my account balance?", "Your current balance and itemised charges are available in the student billing portal.", "Fees"],
  ["Are scholarships available?", "Merit and need-based scholarships are available. Review the Scholarships page and submit the relevant application by its deadline.", "Scholarships"],
  ["How do I apply for financial aid?", "Complete the financial aid form and provide supporting documents to the Student Funding Office.", "Scholarships"],
  ["When are scholarship decisions announced?", "Decision dates vary by award. Applicants are notified by email after the review period closes.", "Scholarships"],
  ["How do I register for courses?", "Use the student portal during your registration window. Your academic adviser can help you confirm program requirements.", "Academics"],
  ["Where can I find the academic calendar?", "Key teaching, examination and recess dates are published in the Academic Calendar section of this portal.", "Academics"],
  ["How do I request an official transcript?", "Submit a transcript request through the Registrar portal. Processing may take several working days.", "Academics"],
  ["What should I do if I miss an examination?", "Contact the Examinations Office as soon as possible and submit the required supporting documents for consideration.", "Examinations"],
  ["How can I appeal a grade?", "First discuss the result with your instructor. If needed, submit a formal grade appeal to the Registrar within the published appeal period.", "Examinations"],
  ["How do I apply for campus housing?", "Submit the accommodation application through the Housing Office. Room offers depend on availability and eligibility.", "Housing"],
  ["Are meals included in residence fees?", "Meal plan options and what each plan covers are listed by Housing and Dining during the application process.", "Housing"],
  ["Who do I contact about a maintenance issue in my room?", "Report residence maintenance issues through the Housing help desk. For urgent safety issues, contact campus security.", "Housing"],
  ["What are the library opening hours?", "The main library is generally open Monday to Friday from 8:00 to 21:00 and weekends from 10:00 to 17:00 during term. Holiday hours may differ.", "Library"],
  ["How do I access library e-resources off campus?", "Sign in to the library website using your university account to access licensed databases and journals remotely.", "Library"],
  ["How many books can I borrow?", "Borrowing limits depend on your status and material type. Check your library account for due dates and current loan limits.", "Library"],
  ["Where can I get help finding a job or internship?", "The Career and Placement Centre offers advising, employer events, CV support and internship listings.", "Placements"],
  ["Does the university guarantee placement after graduation?", "The university provides career services and employer connections but does not guarantee a job or placement.", "Placements"],
  ["How do I reset my university password?", "Use the account recovery link on the sign-in page. Contact IT Help Desk if you cannot verify your account.", "IT Support"],
  ["Where do I report a technical issue?", "Create an IT support ticket with your device, location and a description of the issue. Never include your password.", "IT Support"],
  ["How do I update my contact details?", "Update your address and phone number in the student portal, or contact the Registrar if the fields are locked.", "Student Services"],
  ["Who can help with student wellbeing?", "Student Wellbeing offers confidential guidance and can connect you with counselling and accessibility services.", "Student Services"],
] as const;

async function main() {
  const demoPassword = process.env.DEMO_SEED_PASSWORD;
  if (!demoPassword || demoPassword.length < 12) throw new Error("Set DEMO_SEED_PASSWORD to a demo password of at least 12 characters before seeding.");
  const passwordHash = await hash(demoPassword, 10);
  const admin = await prisma.user.upsert({ where: { email: "admin@northstar.edu" }, update: {}, create: { name: "Portal Administrator", email: "admin@northstar.edu", passwordHash, role: Role.ADMIN } });
  const studentA = await prisma.user.upsert({ where: { email: "maya.student@northstar.edu" }, update: {}, create: { name: "Maya Patel", email: "maya.student@northstar.edu", passwordHash, role: Role.STUDENT } });
  const studentB = await prisma.user.upsert({ where: { email: "arjun.student@northstar.edu" }, update: {}, create: { name: "Arjun Rao", email: "arjun.student@northstar.edu", passwordHash, role: Role.STUDENT } });

  const departmentIds = new Map<string, string>();
  for (const [name, description] of departments) {
    const department = await prisma.department.upsert({ where: { name }, update: { description }, create: { name, description } });
    departmentIds.set(name, department.id);
  }

  const programs: Array<[string, string, string, number, string]> = [
    ["Computer Science", "Bachelor", "4 years", 8400, "Applied Computing"], ["Information Technology", "Bachelor", "4 years", 7900, "Applied Computing"],
    ["Data Science", "Bachelor", "4 years", 8700, "Applied Computing"], ["Software Engineering", "Bachelor", "4 years", 8600, "Applied Computing"],
    ["Business Administration", "Bachelor", "4 years", 7200, "Business and Management"], ["Accounting and Finance", "Bachelor", "4 years", 7100, "Business and Management"],
    ["Mechanical Engineering", "Bachelor", "4 years", 9100, "Engineering"], ["Electrical Engineering", "Bachelor", "4 years", 9200, "Engineering"],
    ["Civil Engineering", "Bachelor", "4 years", 9000, "Engineering"], ["Public Health", "Bachelor", "4 years", 7600, "Health Sciences"],
    ["Psychology", "Bachelor", "4 years", 7000, "Humanities and Social Sciences"], ["Environmental Science", "Bachelor", "4 years", 7800, "Natural Sciences"],
  ];
  for (const [name, level, duration, annualFee, department] of programs) {
    await prisma.program.upsert({ where: { name_departmentId: { name, departmentId: departmentIds.get(department)! } }, update: { level, duration, annualFee }, create: { name, level, duration, annualFee, departmentId: departmentIds.get(department)! } });
  }

  for (const [title, content, category] of faqEntries) {
    const existing = await prisma.knowledgeBaseEntry.findFirst({ where: { title } });
    if (!existing) await prisma.knowledgeBaseEntry.create({ data: { title, content, category, tags: [category.toLowerCase()], published: true } });
  }
  const infoEntries = [
    ["Campus residence and hostel information", "Northstar offers shared and single campus rooms subject to availability. Applications open in spring. Residents have access to study lounges, laundry facilities, dining options and 24-hour campus security. Contact housing@northstar.edu for current room rates and availability.", "Housing"],
    ["Library services and facilities", "The main library provides print collections, e-books, journals, group study rooms, quiet study floors and research support. Students can access licensed digital resources using their university account. Contact library@northstar.edu.", "Library"],
    ["Career and placement services", "The Career and Placement Centre supports students with CV reviews, interview practice, career advising, internship listings, employer events and graduate opportunities. Services support a job search but do not guarantee placement. Contact careers@northstar.edu.", "Placements"],
    ["Scholarship and student funding overview", "Northstar offers competitive merit scholarships and need-based bursaries. Award value, eligibility and deadlines differ. Apply through the Student Funding Office and submit supporting documents by the published date. Contact funding@northstar.edu.", "Scholarships"],
  ] as const;
  for (const [title, content, category] of infoEntries) {
    const existing = await prisma.knowledgeBaseEntry.findFirst({ where: { title } });
    if (!existing) await prisma.knowledgeBaseEntry.create({ data: { title, content, category, tags: [category.toLowerCase()] } });
  }

  for (const event of [
    { title: "Semester 1 begins", startsAt: new Date("2026-08-10T00:00:00Z"), academicYear: "2026-2027" },
    { title: "Mid-semester recess", startsAt: new Date("2026-10-12T00:00:00Z"), endsAt: new Date("2026-10-18T23:59:00Z"), academicYear: "2026-2027" },
    { title: "Semester 1 examinations", startsAt: new Date("2026-12-07T00:00:00Z"), endsAt: new Date("2026-12-18T23:59:00Z"), academicYear: "2026-2027" },
    { title: "Semester 2 begins", startsAt: new Date("2027-01-11T00:00:00Z"), academicYear: "2026-2027" },
  ]) await prisma.calendarEvent.upsert({ where: { id: `calendar-${event.title.toLowerCase().replaceAll(" ", "-")}` }, update: event, create: { ...event, id: `calendar-${event.title.toLowerCase().replaceAll(" ", "-")}` } });

  const contacts = [
    ["Admissions", "admissions@northstar.edu", "+1-555-0101", "Admissions Centre", "Mon-Fri, 9:00-17:00"],
    ["Student Accounts", "accounts@northstar.edu", "+1-555-0102", "Administration Building, 1st floor", "Mon-Fri, 9:00-16:00"],
    ["Housing Office", "housing@northstar.edu", "+1-555-0103", "Residence Services", "Mon-Fri, 8:30-17:00"],
    ["IT Help Desk", "helpdesk@northstar.edu", "+1-555-0104", "Learning Commons", "Mon-Fri, 8:00-18:00"],
    ["Registrar", "registrar@northstar.edu", "+1-555-0105", "Administration Building, 2nd floor", "Mon-Fri, 9:00-16:00"],
    ["Career and Placement Centre", "careers@northstar.edu", "+1-555-0106", "Student Centre, Room 204", "Mon-Fri, 9:00-17:00"],
    ["Main Library", "library@northstar.edu", "+1-555-0107", "Library Building", "Mon-Fri, 8:00-21:00"],
    ["Student Wellbeing", "wellbeing@northstar.edu", "+1-555-0108", "Student Centre, Room 110", "Mon-Fri, 9:00-17:00"],
  ] as const;
  for (const [office, email, phone, location, hours] of contacts) await prisma.contact.upsert({ where: { office }, update: { email, phone, location, hours }, create: { office, email, phone, location, hours } });

  for (const [subject, description, category, priority, userId] of [
    ["Course registration hold", "My registration page shows an unexpected hold. Could someone help me identify the required step?", TicketCategory.ACADEMIC, TicketPriority.MEDIUM, studentA.id],
    ["Fee payment confirmation", "I paid my term fees yesterday but the billing portal still shows the balance as due.", TicketCategory.FEES, TicketPriority.HIGH, studentB.id],
    ["Residence Wi-Fi issue", "The Wi-Fi in my residence room disconnects several times each evening.", TicketCategory.IT, TicketPriority.LOW, studentA.id],
  ] as const) {
    const exists = await prisma.ticket.findFirst({ where: { subject, userId } });
    if (!exists) await prisma.ticket.create({ data: { subject, description, category, priority, userId, status: TicketStatus.OPEN, summary: subject, aiTriageStatus: "PENDING" } });
  }

  console.log(`Seed complete: ${admin.email}, ${studentA.email}, ${studentB.email}; ${faqEntries.length} FAQs and university information loaded.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
