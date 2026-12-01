export type Lesson = {
  id: string;
  title: string;
  minutes: number;
  paragraphs: string[];
  exercise: string;
};

export type Course = {
  id: string;
  title: string;
  category: string;
  level: string;
  description: string;
  color: string;
  lessons: Lesson[];
};

export const courses: Course[] = [
  {
    id: "web-foundations",
    title: "Web foundations",
    category: "Development",
    level: "Beginner",
    description:
      "Understand how pages work, structure meaningful content, and build layouts that adapt to any screen.",
    color: "sage",
    lessons: [
      {
        id: "request-to-page",
        title: "From request to page",
        minutes: 8,
        paragraphs: [
          "Every time you type a web address or follow a link, your browser initiates a conversation with a server using HTTP or HTTPS. First, DNS translates the human-readable domain name into an IP address so your device knows where to connect. Over HTTPS, the browser and server then complete a TLS handshake to encrypt everything sent in both directions.",
          "Once connected, the browser sends an HTTP request containing a method (usually GET for loading a page), a path, and headers describing what formats it accepts. The server processes that request and sends back a response made up of a status code, response headers, and usually a body such as an HTML document.",
          "Status codes tell the browser what happened at a glance. A 200 OK means the resource was found and delivered, 301 or 307 redirects the browser to another location, 404 Not Found means the path does not exist, and 500-series codes indicate a server-side failure. Reading status codes in developer tools is often the fastest way to diagnose a broken page.",
          "As the browser parses the HTML document, it discovers references to stylesheets, scripts, fonts, and images, firing off additional requests for those assets. Keeping HTML focused on structure, CSS on presentation, and JavaScript on behavior keeps pages fast, cacheable, and far easier to debug.",
        ],
        exercise:
          "Open your browser's Network panel, reload a page, and record: (1) the main document status code, (2) two secondary asset requests (CSS, JS, or image), and (3) one response header such as Cache-Control or Content-Type.",
      },
      {
        id: "meaningful-html",
        title: "Give content a structure",
        minutes: 9,
        paragraphs: [
          "Semantic HTML means choosing elements for what the content is, not merely how it looks. Headings (h1 through h6) create a navigable outline, lists (ul, ol) group related items, and landmarks such as header, nav, main, and footer divide a page into clear regions.",
          "Screen readers and keyboard users rely heavily on this structure. A single h1 should introduce the main topic of the page, followed by h2 and h3 subheadings in logical order without skipping levels just to get smaller text. When landmarks are used properly, assistive technology users can jump straight to the main content or navigation.",
          "Distinguishing links from buttons is equally important. Use an anchor (a) with an href when navigating to a new URL or section; use a button when triggering an action such as submitting a form, opening a menu, or toggling a theme. Mixing them up breaks expected keyboard shortcuts like opening links in a new tab or activating buttons with Space.",
          "Forms deserve special care for structure. Every input needs an explicit, visible label connected via htmlFor/id or wrapping, rather than relying on placeholder text that disappears as soon as someone starts typing. Clear labels, fieldsets for grouped options, and descriptive button text make interfaces usable for everyone.",
        ],
        exercise:
          "Write an HTML outline for a course overview page using header, nav, main, h1, h2, and ol. Beside each element, write one sentence explaining why it is better than a generic div.",
      },
      {
        id: "responsive-layouts",
        title: "Build for different screens",
        minutes: 10,
        paragraphs: [
          "People read websites on phones, tablets, laptops, and ultrawide monitors. Instead of designing fixed pixel boxes for one screen size, start with a clean single-column flow that works naturally on narrow viewports and adapts smoothly as space grows.",
          "Comfortable reading requires limiting line length, typically around 60 to 75 characters per line, using max-width on text containers. Relative units such as rem for typography and spacing, alongside fluid grid and flex layouts, let content breathe without horizontal scrolling.",
          "Responsive design is about interaction just as much as visual layout. Touch targets on mobile need enough size and spacing so users do not tap the wrong control by accident. On larger screens, multi-column grids work well for card catalogs, while sidebars should collapse or stack cleanly on small viewports.",
          "Always test zoom and keyboard navigation alongside viewport resizing. A layout that looks tidy at 100% desktop zoom can overlap or clip text when a user increases browser font size to 150% or navigates with Tab.",
        ],
        exercise:
          "Resize a course page from 375px wide to 1280px wide in your browser. Note two layout changes (columns, spacing, or navigation wrapping) and verify that no horizontal scrollbar appears at either width.",
      },
      {
        id: "usable-forms",
        title: "Make forms understandable",
        minutes: 9,
        paragraphs: [
          "Forms are where users commit real actions—signing in, enrolling, or updating settings—so clarity matters more than decoration. Ask only for fields genuinely needed for the task, and place them in a predictable top-to-bottom order.",
          "Communicate constraints upfront before someone submits. If a password requires at least 8 characters or a slug only allows lowercase letters and hyphens, state that near the field instead of surprising the user with an error afterward.",
          "When validation fails, keep the user's valid input intact, move focus or attention clearly to what needs fixing, and explain how to fix it in plain language. Never rely on red borders alone—pair visual cues with accessible text (such as role='alert') so screen readers announce the problem.",
          "Finally, handle submission states explicitly. Disable the submit button or show a pending indicator while a request is in flight so users do not accidentally submit twice, and show a clear confirmation message once the change succeeds.",
        ],
        exercise:
          "Design a two-field course feedback form. Write the exact label, helper hint, inline error message, and success confirmation message for both fields.",
      },
      {
        id: "interface-state",
        title: "Think in interface states",
        minutes: 9,
        paragraphs: [
          "Static mockups usually show the happy path where data is already loaded and everything fits neatly. Real interfaces move through multiple states: initial loading, populated data, empty results, validation errors, and network failures.",
          "Designing each of these states deliberately prevents blank screens and confusing buttons. An empty search result should tell the user nothing matched and offer a quick way to clear filters; an error state should explain what failed without exposing technical stack traces and provide a retry path.",
          "Keep your state minimal by deriving values instead of duplicating them. For example, if you have the full list of courses, a search query, and a selected category, compute the filtered list during render rather than storing a second filteredCourses array that can fall out of sync.",
          "Be careful where state lives. Ephemeral UI state like whether a dropdown is open belongs in the component, shareable filters often belong in URL parameters, and durable user data like enrollments belongs in a database.",
        ],
        exercise:
          "Map out all five states (idle, loading, success, empty, error) for a 'Mark lesson complete' button, including what the button displays and whether it is clickable in each state.",
      },
      {
        id: "review-a-page",
        title: "Review a page before sharing",
        minutes: 10,
        paragraphs: [
          "Before calling a page finished, test it the way a real visitor would—starting with the primary task from start to finish, then deliberately trying edge cases such as an empty search, a broken URL, or a slow connection.",
          "Walk through the entire page using only the keyboard (Tab, Shift+Tab, Enter, Space, and Escape). Every interactive element should be reachable in a logical order and show a clear focus ring. Modals and drawers should close cleanly with Escape.",
          "Check color contrast in both light and dark themes, verify that images or icons have appropriate alt text or aria-hidden attributes, and confirm that headings form a clean hierarchy.",
          "When you find a bug, write down exact reproduction steps, expected behavior, and actual behavior. Clear defect notes make fixes faster and give you a checklist to re-test once the change is deployed.",
        ],
        exercise:
          "Perform a 5-minute audit of any page on Curio using only your keyboard. Record one focus-order observation, one contrast or readability check, and one edge case you tested.",
      },
    ],
  },
  {
    id: "database-essentials",
    title: "Database essentials",
    category: "Data",
    level: "Beginner",
    description:
      "Turn application requirements into tables, relationships, and dependable data rules.",
    color: "sand",
    lessons: [
      {
        id: "tables-and-keys",
        title: "Tables, rows, and keys",
        minutes: 8,
        paragraphs: [
          "A relational database organizes information into tables with a fixed set of typed columns. Each row represents one distinct entity—such as a single course, user profile, or enrollment—while columns hold its attributes like title, category, or creation timestamp.",
          "Every table needs a primary key that uniquely and permanently identifies each row. Using a course title or user email as a primary key causes headaches later when titles are edited or emails change. Surrogate keys such as UUIDs or auto-incrementing integers stay stable forever.",
          "Choosing strict column types and nullability rules early prevents dirty data from entering the system. Marking required fields as NOT NULL and using constrained types (integers for durations, timestamps with time zones for events) shifts basic correctness checks into the database itself.",
          "Think carefully about defaults as well. Setting created_at to default to now() and course status to default to 'draft' ensures new rows always start in a valid, predictable state even if a caller omits optional fields.",
        ],
        exercise:
          "Design a courses table with six columns. Specify each column's data type, whether it allows NULL, its default value if any, and which column serves as the primary key.",
      },
      {
        id: "relationships",
        title: "Connect students and courses",
        minutes: 10,
        paragraphs: [
          "Real applications rarely live in a single table; their value comes from how records relate. A one-to-many relationship connects one course to many lessons by storing a course_id foreign key on each lesson row.",
          "Foreign keys enforce referential integrity: the database refuses to save a lesson pointing to a nonexistent course, and cascading delete rules (ON DELETE CASCADE) can clean up child lessons automatically if a draft course is removed.",
          "When two entities can link to many of each other—like students and courses—you need a many-to-many join table, often called enrollments. Each enrollment row connects one student_id to one course_id and can store extra relationship metadata such as enrolled_at.",
          "Adding a composite unique constraint on (student_id, course_id) guarantees a student cannot enroll in the same course twice, even if they double-click the Enroll button or send two concurrent requests.",
        ],
        exercise:
          "Diagram the tables users, courses, lessons, and enrollments. Label each foreign key, its cardinality (1:N or N:M), and explain what happens if a user tries to enroll twice.",
      },
      {
        id: "reliable-writes",
        title: "Keep data consistent",
        minutes: 9,
        paragraphs: [
          "Frontend validation improves user experience, and server validation blocks bad requests, but database constraints remain the final safety net when concurrent requests overlap or multiple services write to the same tables.",
          "Check constraints let the database enforce domain rules directly—for example, ensuring lesson minutes are greater than zero or course status is one of 'draft', 'pending', 'published', or 'archived'. Even a buggy script cannot insert invalid values past a check constraint.",
          "When an operation requires multiple writes that must succeed or fail together, wrap them in a transaction. If creating a user account also inserts a profile and assigns a default role, a transaction ensures a partial failure never leaves an orphaned user without a role.",
          "Indexes dramatically speed up lookups on frequently filtered columns like course_id or slug, turning full-table scans into quick index lookups. However, every index adds slight overhead on inserts and updates, so index the columns your queries actually filter or join on.",
        ],
        exercise:
          "Describe a multi-step action in a learning platform (such as deleting an account or publishing a course with an audit log) and explain what inconsistency would occur without a transaction.",
      },
      {
        id: "query-with-purpose",
        title: "Ask focused questions of data",
        minutes: 9,
        paragraphs: [
          "Fetching everything with SELECT * wastes bandwidth, slows serialization, and risks leaking internal columns you never intended to display. Always select only the columns needed for the current view.",
          "For example, a catalog page only needs course id, title, category, level, summary, and lesson count—not full lesson paragraphs. Separating summary queries from detail queries keeps pages snappy as content grows.",
          "Predictable ordering matters whenever lists are paginated or refreshed. When sorting by created_at, add a unique tie-breaker like id (ORDER BY created_at DESC, id DESC) so rows with identical timestamps never jump around between page loads.",
          "Finally, always apply pagination or row limits (such as LIMIT 20) on unbounded lists like audit logs or catalog searches so a growing database never overwhelms server memory.",
        ],
        exercise:
          "Write a SQL query (or pseudocode query) to fetch the 10 most recently published courses, returning only catalog fields, with a stable tie-breaker.",
      },
      {
        id: "schema-changes",
        title: "Change a schema carefully",
        minutes: 10,
        paragraphs: [
          "Databases evolve alongside features. Storing schema changes as versioned migration files ensures every developer, staging environment, and production database runs the exact same structural updates in order.",
          "Additive changes—like adding a nullable column or a new index—are usually safe. Breaking changes—like renaming a column, tightening a NOT NULL constraint, or dropping a table—can crash running application code if deployed out of order.",
          "Use an expand-and-contract pattern for zero-downtime changes: first add the new column as nullable, backfill existing rows, update the application to read and write the new column, and only remove the old column in a later migration.",
          "Always test migrations against realistic sample data before running them on production, and verify that row-level security policies and indexes are updated alongside the table definition.",
        ],
        exercise:
          "Outline a 4-step expand-and-contract migration plan to rename a course column from description to summary without breaking a live website.",
      },
      {
        id: "recovery-basics",
        title: "Plan for mistakes and recovery",
        minutes: 8,
        paragraphs: [
          "Accidents happen: a mistaken UPDATE without a WHERE clause, a dropped table, or a faulty migration. Backups protect you only if you have verified that they actually restore cleanly.",
          "Two numbers shape every recovery plan: Recovery Point Objective (how much recent data you can afford to lose, such as 5 minutes vs. 24 hours) and Recovery Time Objective (how long the service can stay offline while restoring).",
          "Never test a restore directly onto your production database. Restore into an isolated staging environment, verify row counts, constraints, and application sign-in, and document any manual steps required.",
          "Combine automated daily snapshots or point-in-time recovery with preventive habits: avoid destructive commands in routine setup scripts, require explicit confirmation for account deletion, and log administrative changes.",
        ],
        exercise:
          "Write a 5-step disaster recovery checklist for an accidental deletion of a published course, including isolation and verification steps.",
      },
    ],
  },
  {
    id: "secure-web-basics",
    title: "Secure web basics",
    category: "Security",
    level: "Beginner",
    description:
      "Learn where trust ends: permissions, input validation, and careful handling of secrets.",
    color: "lavender",
    lessons: [
      {
        id: "identity-and-access",
        title: "Identity is not permission",
        minutes: 9,
        paragraphs: [
          "Authentication answers 'Who are you?'—typically by verifying a password and issuing a signed session cookie. Authorization answers 'What are you allowed to do?'—deciding whether that user may view, edit, or delete a specific record.",
          "A common vulnerability called Broken Object Level Authorization (BOLA/IDOR) happens when an app checks that a user is logged in, but forgets to check whether they own the requested resource. Changing a courseId or enrollmentId in a request should never grant access to someone else's data.",
          "Hiding a button in the UI is purely cosmetic; attackers call endpoints and server actions directly using curl or browser developer tools. Every protected read and write must enforce role and ownership checks on the server—and ideally in database Row-Level Security (RLS) policies as well.",
          "Never trust user IDs, roles, or prices sent from the browser. Always derive the current user's ID and role from a server-verified session on every request.",
        ],
        exercise:
          "Write the server-side authorization rules for three actions: (1) enrolling in a course, (2) adding a lesson to a course, and (3) publishing a pending course.",
      },
      {
        id: "untrusted-input",
        title: "Treat input as untrusted",
        minutes: 9,
        paragraphs: [
          "Every piece of data arriving from outside your server—form fields, query parameters, JSON bodies, URLs, and HTTP headers—must be treated as untrusted, even when your own frontend generated it.",
          "Validate structure, types, lengths, and allowed enum values on the server using a schema library such as Zod before touching the database. Reject unexpected fields, enforce maximum lengths to prevent payload abuse, and validate UUIDs before querying.",
          "Use parameterized queries or typed query builders instead of concatenating user input into SQL strings. Parameterization keeps SQL syntax and user data strictly separate, neutralizing SQL injection.",
          "Be equally careful with URLs and redirects. Accepting a ?next= parameter without validating that it stays on your own origin creates an open redirect that attackers can abuse in phishing links.",
        ],
        exercise:
          "Inspect a signup or course-creation payload and list 4 server-side validation rules (type, min/max length, format, and allowed values) that should be enforced.",
      },
      {
        id: "secrets-and-checks",
        title: "Protect secrets and verify boundaries",
        minutes: 8,
        paragraphs: [
          "Anything shipped to the browser—JavaScript bundles, environment variables prefixed for the client, or HTML source—is completely visible to anyone who opens DevTools. Privileged keys such as database service-role keys or webhook signing secrets must stay strictly on the server.",
          "Keep .env files out of Git using .gitignore, maintain a .env.example with empty placeholders, and rotate any credential immediately if it is ever exposed in logs, screenshots, or commits.",
          "Configure session cookies with HttpOnly (blocking JavaScript access against XSS), Secure (HTTPS-only in production), and SameSite=Lax to defend against cross-site request forgery.",
          "Security is verified by testing negative cases, not just happy paths. Regularly test that unauthenticated users, students, and cross-origin callers are denied when they attempt privileged actions.",
        ],
        exercise:
          "Build a 3x3 permission test matrix (Signed out, Student, Admin) against three actions: View published lesson, Create draft course, and Publish course.",
      },
      {
        id: "safe-content",
        title: "Handle user content carefully",
        minutes: 9,
        paragraphs: [
          "When user-submitted text is rendered in another person's browser, unsafe HTML rendering can execute malicious JavaScript—a flaw known as Cross-Site Scripting (XSS). Frameworks like React escape text by default, so render user strings as plain text rather than injecting raw HTML.",
          "Add defense-in-depth with HTTP security headers: Content-Security-Policy (CSP) restricts where scripts and connections may load from, X-Frame-Options: DENY prevents clickjacking inside iframes, and X-Content-Type-Options: nosniff stops browsers from guessing file types.",
          "If your application ever accepts file uploads or external URLs, validate content types on the server, enforce strict file size limits, and avoid letting the server fetch arbitrary user-supplied URLs (which can trigger Server-Side Request Forgery, or SSRF).",
          "Even webhook integrations need strict URL allowlists: require HTTPS on port 443, reject IP literals and internal hostnames, and verify DNS resolution does not point to private or loopback IP ranges.",
        ],
        exercise:
          "Explain how Content-Security-Policy and HttpOnly cookies work together to reduce the impact if an XSS bug were ever introduced.",
      },
      {
        id: "abuse-and-limits",
        title: "Make repeated requests predictable",
        minutes: 9,
        paragraphs: [
          "Even legitimate endpoints can be abused if callers can invoke them thousands of times per second. Rate limiting caps request frequency per IP or user over a sliding or fixed window, returning HTTP 429 with a Retry-After header when exceeded.",
          "Bound your rate limiter's memory as well. An in-memory Map that tracks IPs without ever pruning expired entries or capping total size can itself be exhausted by an attacker rotating source addresses.",
          "Protect against accidental double-submissions and race conditions using idempotency keys or database unique constraints. For example, upserting an enrollment on (student_id, course_id) ensures two simultaneous clicks create only one record.",
          "Set sensible request body size limits and short outbound timeouts (such as 5 seconds for webhooks) so slow or oversized requests cannot tie up server workers.",
        ],
        exercise:
          "Design a rate-limiting and idempotency strategy for a password-reset endpoint and a course-enrollment endpoint.",
      },
      {
        id: "security-review",
        title: "Turn assumptions into checks",
        minutes: 10,
        paragraphs: [
          "Good security is not a one-time checklist before launch—it is a habit of questioning assumptions every time a route, query, or integration changes. Start by listing what assets matter most: user accounts, role assignments, private drafts, and credentials.",
          "For every endpoint, verify five questions: Who can call it? How is identity proven? How is input validated? What happens if it is called repeatedly or cross-origin? What information appears in error messages?",
          "Avoid leaking internal details—like stack traces, SQL errors, or migration filenames—in user-facing responses. Log detailed diagnostics safely on the server while returning calm, generic messages to the client.",
          "Finally, after fixing any bug or vulnerability, actively try to bypass your own fix with edge-case inputs before marking the issue resolved.",
        ],
        exercise:
          "Pick one API route or server action in Curio and answer all five security review questions in writing.",
      },
    ],
  },
];

export function getCourse(id: string): Course | undefined {
  return courses.find((course) => course.id === id);
}
