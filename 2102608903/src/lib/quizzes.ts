export type QuizQuestion = {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type PublicQuizQuestion = {
  id: string;
  prompt: string;
  options: string[];
};

export type QuizCheckResult = {
  score: number;
  total: number;
  results: {
    id: string;
    selectedIndex: number | null;
    correctIndex: number;
    correct: boolean;
    explanation: string;
  }[];
};

const LESSON_QUIZZES: Record<string, QuizQuestion[]> = {
  // --- Demo: Web foundations ---
  'request-to-page': [
    {
      id: 'q1',
      prompt: 'What does DNS do before your browser connects to a web server?',
      options: [
        'Encrypts the HTML body with TLS',
        'Translates the domain name into an IP address',
        'Compiles CSS and JavaScript bundles',
      ],
      correctIndex: 1,
      explanation: 'DNS resolves the human-readable domain name into an IP address so your device knows where to connect.',
    },
    {
      id: 'q2',
      prompt: 'Which HTTP status code indicates that a requested path was not found?',
      options: ['200', '307', '404'],
      correctIndex: 2,
      explanation: '200 means OK, 307 is a redirect, and 404 Not Found means the requested path does not exist.',
    },
  ],
  'meaningful-html': [
    {
      id: 'q1',
      prompt: 'When should you use a <button> element instead of an <a> link?',
      options: [
        'When navigating to another URL',
        'When triggering an in-page action such as submitting a form or toggling a menu',
        'Whenever you want bold text inside a heading',
      ],
      correctIndex: 1,
      explanation: 'Links (a with href) navigate to another URL or section; buttons trigger actions.',
    },
    {
      id: 'q2',
      prompt: 'Why should form inputs use visible labels instead of relying only on placeholder text?',
      options: [
        'Placeholder text disappears as soon as someone starts typing',
        'Placeholders prevent the form from submitting over HTTPS',
        'Labels automatically encrypt the input value',
      ],
      correctIndex: 0,
      explanation: 'Explicit, visible labels remain available after a user starts typing and are announced reliably by screen readers.',
    },
  ],
  'responsive-layouts': [
    {
      id: 'q1',
      prompt: 'What line length range is recommended for comfortable reading on wide screens?',
      options: ['15 to 25 characters', '60 to 75 characters', '140 to 180 characters'],
      correctIndex: 1,
      explanation: 'Limiting text containers to roughly 60–75 characters per line keeps prose easy to scan.',
    },
    {
      id: 'q2',
      prompt: 'Why should you test a layout at 150% browser zoom and with Tab navigation?',
      options: [
        'To catch clipped text, overlapping controls, and keyboard focus issues',
        'To force the browser to bypass CSS Grid',
        'To disable responsive media queries',
      ],
      correctIndex: 0,
      explanation: 'Zoom and keyboard testing reveal text clipping, overlap, and focus-order problems that 100% desktop views miss.',
    },
  ],
  'usable-forms': [
    {
      id: 'q1',
      prompt: 'What should a form do when server or client validation fails?',
      options: [
        'Clear all fields and reload the page',
        'Keep valid input intact and explain what needs fixing in plain language',
        'Show only a red border with no error text',
      ],
      correctIndex: 1,
      explanation: 'Preserving valid entries and pairing visual cues with accessible error text helps users fix mistakes quickly.',
    },
    {
      id: 'q2',
      prompt: 'Why should a submit button show a pending/disabled state while a request is in flight?',
      options: [
        'To prevent accidental duplicate submissions',
        'To skip server-side validation',
        'To hide the form labels',
      ],
      correctIndex: 0,
      explanation: 'Disabling or showing a pending state prevents users from accidentally submitting the same form twice.',
    },
  ],
  'interface-state': [
    {
      id: 'q1',
      prompt: 'What is the cleanest way to handle a filtered course list when you already have the courses, query, and category?',
      options: [
        'Store a second synchronized filteredCourses array in state',
        'Compute the filtered list during render from the existing state',
        'Reload the entire page on every keystroke',
      ],
      correctIndex: 1,
      explanation: 'Deriving filtered values during render avoids keeping a duplicate array synchronized.',
    },
    {
      id: 'q2',
      prompt: 'Which interface states should be designed deliberately alongside the happy path?',
      options: [
        'Loading, empty results, validation errors, and network failures',
        'Only the populated success state',
        'Only the 404 page',
      ],
      correctIndex: 0,
      explanation: 'Naming loading, empty, error, and populated states prevents blank screens and confusing controls.',
    },
  ],
  'review-a-page': [
    {
      id: 'q1',
      prompt: 'Which keys should you use when auditing keyboard navigation across a page?',
      options: [
        'Tab, Shift+Tab, Enter, Space, and Escape',
        'Only the mouse scroll wheel',
        'F12 and PrintScreen only',
      ],
      correctIndex: 0,
      explanation: 'Testing Tab, Shift+Tab, Enter, Space, and Escape verifies focus order, control activation, and drawer dismissal.',
    },
    {
      id: 'q2',
      prompt: 'What makes a bug report actionable before sharing a fix?',
      options: [
        'Exact reproduction steps, expected behavior, and actual behavior',
        'Only a screenshot without context',
        'Assuming it works because the build compiled',
      ],
      correctIndex: 0,
      explanation: 'Clear reproduction steps, expected behavior, and actual behavior make fixes faster to verify.',
    },
  ],

  // --- Demo: Database essentials ---
  'tables-and-keys': [
    {
      id: 'q1',
      prompt: 'Why do course titles or user emails make poor primary keys?',
      options: [
        'They can change or repeat over time',
        'Databases cannot store text columns',
        'Primary keys must always be negative numbers',
      ],
      correctIndex: 0,
      explanation: 'Primary keys should stay stable forever; surrogate keys like UUIDs do not break when titles or emails change.',
    },
    {
      id: 'q2',
      prompt: 'What is the benefit of NOT NULL constraints and column defaults in the database?',
      options: [
        'They guarantee new rows start in a valid, predictable state at the storage boundary',
        'They replace the need for primary keys',
        'They allow duplicate rows with identical keys',
      ],
      correctIndex: 0,
      explanation: 'NOT NULL rules and defaults prevent invalid or incomplete rows from entering the table.',
    },
  ],
  'relationships': [
    {
      id: 'q1',
      prompt: 'How do relational databases model a many-to-many relationship between students and courses?',
      options: [
        'By storing a comma-separated list of course IDs inside one text column',
        'With a join table (such as enrollments) linking student_id and course_id',
        'By duplicating the entire courses table for every student',
      ],
      correctIndex: 1,
      explanation: 'A join table (enrollments) connects student_id and course_id cleanly and can hold metadata like enrolled_at.',
    },
    {
      id: 'q2',
      prompt: 'What prevents a student from enrolling in the same course twice during concurrent requests?',
      options: [
        'A composite unique constraint on (student_id, course_id)',
        'Disabling the Enroll button in CSS',
        'Using a longer course title',
      ],
      correctIndex: 0,
      explanation: 'A unique constraint on (student_id, course_id) enforces uniqueness even when two requests arrive simultaneously.',
    },
  ],
  'reliable-writes': [
    {
      id: 'q1',
      prompt: 'Why should multi-step related writes (like creating a user, profile, and role) run inside a transaction?',
      options: [
        'So all steps succeed or fail together without leaving partial data',
        'To skip foreign key checks',
        'To make the SQL query return more columns',
      ],
      correctIndex: 0,
      explanation: 'Transactions ensure atomicity so a partial failure never leaves orphaned records.',
    },
    {
      id: 'q2',
      prompt: 'What tradeoff comes with adding database indexes?',
      options: [
        'They speed up filtered lookups but add slight storage and write overhead',
        'They delete old rows automatically',
        'They disable unique constraints',
      ],
      correctIndex: 0,
      explanation: 'Indexes accelerate reads on filtered/joined columns while adding modest overhead on inserts and updates.',
    },
  ],
  'query-with-purpose': [
    {
      id: 'q1',
      prompt: 'Why should a catalog query select only needed columns instead of SELECT *?',
      options: [
        'To save bandwidth, speed serialization, and avoid exposing unneeded columns',
        'Because SELECT * is forbidden in PostgreSQL',
        'To automatically sort rows alphabetically',
      ],
      correctIndex: 0,
      explanation: 'Selecting only required columns keeps responses fast and avoids leaking internal columns.',
    },
    {
      id: 'q2',
      prompt: 'Why add a unique tie-breaker (like id) when ordering by created_at?',
      options: [
        'So rows with identical timestamps keep a stable order across page loads',
        'To remove the need for a WHERE clause',
        'To sort NULL values first',
      ],
      correctIndex: 0,
      explanation: 'A unique tie-breaker guarantees deterministic ordering when multiple rows share the same timestamp.',
    },
  ],
  'schema-changes': [
    {
      id: 'q1',
      prompt: 'What is the expand-and-contract migration pattern?',
      options: [
        'Add a nullable column, backfill rows, update code, then drop the old column later',
        'Drop the old table first and recreate it during peak traffic',
        'Edit production tables manually without migration files',
      ],
      correctIndex: 0,
      explanation: 'Expand-and-contract lets old and new application versions coexist during zero-downtime deployments.',
    },
    {
      id: 'q2',
      prompt: 'Why store schema changes as versioned migration files?',
      options: [
        'So every environment runs the exact same structural changes in order',
        'To bypass row-level security policies',
        'To avoid using primary keys',
      ],
      correctIndex: 0,
      explanation: 'Versioned migrations keep local, staging, and production schemas consistent and repeatable.',
    },
  ],
  'recovery-basics': [
    {
      id: 'q1',
      prompt: 'Where should you test restoring a database backup?',
      options: [
        'In an isolated staging environment, never directly over live production data',
        'Directly onto the production database during business hours',
        'Nowhere—creating a backup guarantees it restores cleanly',
      ],
      correctIndex: 0,
      explanation: 'Testing restores in an isolated environment verifies data integrity without risking live production records.',
    },
    {
      id: 'q2',
      prompt: 'What does Recovery Point Objective (RPO) measure?',
      options: [
        'How much recent data you can afford to lose between backups',
        'The maximum number of columns in a table',
        'The number of users enrolled in a course',
      ],
      correctIndex: 0,
      explanation: 'RPO defines the acceptable window of recent data loss; RTO defines acceptable downtime.',
    },
  ],

  // --- Demo: Secure web basics ---
  'identity-and-access': [
    {
      id: 'q1',
      prompt: 'What is the difference between authentication and authorization?',
      options: [
        'Authentication verifies who you are; authorization decides what you may access',
        'Authentication checks CSS styles; authorization checks HTML tags',
        'They are identical and handled only in browser JavaScript',
      ],
      correctIndex: 0,
      explanation: 'Authentication establishes identity; authorization checks role and resource ownership.',
    },
    {
      id: 'q2',
      prompt: 'What is Broken Object Level Authorization (BOLA/IDOR)?',
      options: [
        'Checking that a user is logged in, but forgetting to verify they own the requested record',
        'Using HTTPS instead of HTTP',
        'Forgetting to add a footer to a page',
      ],
      correctIndex: 0,
      explanation: 'BOLA/IDOR happens when changing an ID in a request grants access to another user’s resource.',
    },
  ],
  'untrusted-input': [
    {
      id: 'q1',
      prompt: 'Why is client-side validation alone never enough for security?',
      options: [
        'Callers can bypass the browser and send raw requests directly to the server',
        'Browsers cannot validate email addresses',
        'Server validation disables HTTPS',
      ],
      correctIndex: 0,
      explanation: 'Attackers can call endpoints directly with curl or DevTools, so the server must validate every input.',
    },
    {
      id: 'q2',
      prompt: 'What vulnerability happens when a ?next= redirect parameter is not validated to stay on your origin?',
      options: ['Open redirect', 'Memory leak', 'DNS caching'],
      correctIndex: 0,
      explanation: 'Unvalidated redirect targets create open-redirect vulnerabilities that can be abused in phishing links.',
    },
  ],
  'secrets-and-checks': [
    {
      id: 'q1',
      prompt: 'Why should auth cookies be marked HttpOnly?',
      options: [
        'To block browser JavaScript from reading session tokens',
        'To allow CSS to style the cookie',
        'To disable HTTPS in production',
      ],
      correctIndex: 0,
      explanation: 'HttpOnly prevents client-side scripts from accessing sensitive session cookies.',
    },
    {
      id: 'q2',
      prompt: 'How should you verify security boundaries after building a feature?',
      options: [
        'Test denied/negative cases (signed-out, wrong role, cross-origin) as well as happy paths',
        'Assume a successful TypeScript build proves security',
        'Test only with an admin account',
      ],
      correctIndex: 0,
      explanation: 'Testing negative and unauthorized cases verifies that access boundaries actually block disallowed actions.',
    },
  ],
  'safe-content': [
    {
      id: 'q1',
      prompt: 'What does X-Frame-Options: DENY protect against?',
      options: [
        'Clickjacking by preventing the site from being embedded in iframes',
        'SQL injection in database migrations',
        'Duplicate form submissions',
      ],
      correctIndex: 0,
      explanation: 'X-Frame-Options: DENY (alongside CSP frame-ancestors none) prevents clickjacking.',
    },
    {
      id: 'q2',
      prompt: 'Which controls are essential for webhook URLs to prevent SSRF?',
      options: [
        'Require HTTPS on port 443, reject IP literals/internal suffixes, and check resolved DNS IPs',
        'Allow any http:// URL as long as it ends in .com',
        'Follow all HTTP redirects automatically',
      ],
      correctIndex: 0,
      explanation: 'Enforcing HTTPS port 443, disabling redirects, and checking DNS resolution prevents SSRF to internal networks.',
    },
  ],
  'abuse-and-limits': [
    {
      id: 'q1',
      prompt: 'Why must an in-memory rate-limit Map prune expired entries or cap its size?',
      options: [
        'So attackers rotating IPs cannot exhaust server memory',
        'To make passwords longer',
        'To allow unlimited requests per second',
      ],
      correctIndex: 0,
      explanation: 'An unbounded Map leaks memory under distributed traffic unless expired entries are pruned and total size is capped.',
    },
    {
      id: 'q2',
      prompt: 'What HTTP status code should an API return when a caller exceeds the rate limit?',
      options: ['429 (Too Many Requests)', '200 (OK)', '301 (Moved Permanently)'],
      correctIndex: 0,
      explanation: 'HTTP 429 with a Retry-After header signals rate limiting clearly.',
    },
  ],
  'security-review': [
    {
      id: 'q1',
      prompt: 'What should user-facing error messages avoid exposing?',
      options: [
        'Stack traces, raw SQL errors, and internal migration filenames',
        'Clear instructions on how to fix a form field',
        'Generic "Please try again" messages',
      ],
      correctIndex: 0,
      explanation: 'Keep detailed diagnostics in server logs and return calm, generic messages to users.',
    },
    {
      id: 'q2',
      prompt: 'What should you do right after fixing a security bug?',
      options: [
        'Actively try to bypass your own fix with edge-case inputs',
        'Skip re-testing if the code compiles',
        'Disable rate limiting',
      ],
      correctIndex: 0,
      explanation: 'Attempting edge-case bypasses verifies that the fix holds against real attack variants.',
    },
  ],

  // --- Supabase Classroom Lessons (16 UUIDs, strictly grounded in each lesson) ---
  'd79d1811-7e0d-41a6-8247-daeacdbf5c5c': [
    {
      id: 'q1',
      prompt: 'What happens during HTTPS connection setup after DNS resolves the domain?',
      options: [
        'A TLS handshake encrypts the connection between browser and server',
        'The browser skips status codes',
        'The server deletes response headers',
      ],
      correctIndex: 0,
      explanation: 'After DNS resolves the IP, the browser and server complete a TLS handshake for HTTPS encryption.',
    },
    {
      id: 'q2',
      prompt: 'Which tool helps you spot slow assets, unexpected redirects, or missing resources?',
      options: ['The browser Network panel', 'The CSS color picker', 'LocalStorage'],
      correctIndex: 0,
      explanation: 'Inspecting requests in the browser Network panel reveals status codes, redirects, and asset timings.',
    },
  ],
  '10c0d4f1-7572-47ba-a1e4-ef9648130ad6': [
    {
      id: 'q1',
      prompt: 'Why do screen readers and keyboard users rely on landmarks like <main> and <nav>?',
      options: [
        'They allow jumping directly to primary content or navigation',
        'They automatically translate text into other languages',
        'They hide headings from the page',
      ],
      correctIndex: 0,
      explanation: 'Landmarks and a logical heading hierarchy let assistive-technology users jump straight to key regions.',
    },
    {
      id: 'q2',
      prompt: 'Which element should be used for navigating to another URL?',
      options: ['An <a> link with href', 'A <div> with an onClick', 'A <span>'],
      correctIndex: 0,
      explanation: 'Use <a href="..."> for navigation and <button> for in-page actions.',
    },
  ],
  '801e63b8-92b1-4029-9161-5efcb4c9aba5': [
    {
      id: 'q1',
      prompt: 'How should responsive layouts start before expanding into multi-column grids?',
      options: [
        'With a readable single-column flow for narrow phones',
        'With a fixed 1400px pixel width',
        'With horizontal scrolling enabled',
      ],
      correctIndex: 0,
      explanation: 'Starting with a single-column flow works naturally on narrow viewports and scales up cleanly.',
    },
    {
      id: 'q2',
      prompt: 'At what zoom level should you test alongside 375px mobile width?',
      options: ['150%–200% browser zoom', '10% zoom only', 'Desktop 100% only'],
      correctIndex: 0,
      explanation: 'Testing 150%–200% zoom catches clipped text or overlapping controls early.',
    },
  ],
  'e267c4e9-705f-4160-ac61-482dd5559df0': [
    {
      id: 'q1',
      prompt: 'What should a form do with valid user entries when another field fails validation?',
      options: [
        'Preserve valid entries and explain what needs fixing in plain language',
        'Erase the entire form',
        'Show only a color change with no text',
      ],
      correctIndex: 0,
      explanation: 'Preserving valid input and pairing visual cues with accessible alert text prevents frustration.',
    },
    {
      id: 'q2',
      prompt: 'Why show a pending or disabled state on a submit button during a request?',
      options: [
        'To prevent accidental duplicate submissions',
        'To skip validation',
        'To clear cookies',
      ],
      correctIndex: 0,
      explanation: 'A pending/disabled state prevents double-clicks from submitting the form twice.',
    },
  ],
  '2e9bf99e-1069-4dec-9e2c-5bd90d526d99': [
    {
      id: 'q1',
      prompt: 'Why is a UUID better than a course title as a primary key?',
      options: [
        'A UUID stays stable even when the course title is edited',
        'UUIDs allow duplicate rows',
        'Titles cannot be stored in SQL',
      ],
      correctIndex: 0,
      explanation: 'Stable surrogate keys like UUIDs prevent relationships from breaking when titles change.',
    },
    {
      id: 'q2',
      prompt: 'What do NOT NULL constraints and column defaults enforce?',
      options: [
        'New rows always start in a valid, predictable state at the storage boundary',
        'Anyone can insert empty records',
        'Tables do not need types',
      ],
      correctIndex: 0,
      explanation: 'NOT NULL and sensible defaults catch incomplete or invalid writes at the database boundary.',
    },
  ],
  'acb1f320-5494-4746-9c97-6ac9e61f5815': [
    {
      id: 'q1',
      prompt: 'What does Row-Level Security (RLS) protect against if an application query forgets a filter?',
      options: [
        'PostgreSQL itself blocks users from reading or modifying unauthorized rows',
        'It disables all SQL queries',
        'It automatically backs up the browser',
      ],
      correctIndex: 0,
      explanation: 'RLS enforces row access directly inside PostgreSQL using auth.uid() and ownership/role checks.',
    },
    {
      id: 'q2',
      prompt: 'How should RLS policies be verified?',
      options: [
        'Test both allowed and denied queries across student, instructor, and admin roles',
        'Test only with the database superuser',
        'Skip testing if the policy compiles',
      ],
      correctIndex: 0,
      explanation: 'Testing allowed and denied queries across roles proves the policies actually enforce boundaries.',
    },
  ],
  '6c1a4637-4873-4b6a-8947-3061257c8835': [
    {
      id: 'q1',
      prompt: 'What does a UNIQUE constraint on (student_id, course_id) guarantee?',
      options: [
        'A student cannot enroll in the same course twice even if requests race',
        'A student can only enroll in one course total',
        'Course titles must be unique per student',
      ],
      correctIndex: 0,
      explanation: 'The composite unique constraint prevents duplicate enrollments even under concurrent requests.',
    },
    {
      id: 'q2',
      prompt: 'Which columns are best to index with B-tree indexes?',
      options: [
        'Columns frequently used in WHERE filters, JOINs, and foreign keys',
        'Every single column regardless of queries',
        'Only boolean columns',
      ],
      correctIndex: 0,
      explanation: 'Indexing real filter and join columns speeds up lookups while avoiding unnecessary write overhead.',
    },
  ],
  '76ff00ce-b1d5-44c2-8056-aa8c40a08da4': [
    {
      id: 'q1',
      prompt: 'Which type of schema change is generally safe to deploy alongside running code?',
      options: [
        'Additive changes like adding a new nullable column or index',
        'Dropping an active column immediately',
        'Renaming a column in-place without updating readers',
      ],
      correctIndex: 0,
      explanation: 'Additive changes do not break existing queries, whereas dropping or renaming active columns requires expand-and-contract.',
    },
    {
      id: 'q2',
      prompt: 'What should you verify whenever a migration creates or alters tables?',
      options: [
        'RLS policies, grants, and indexes',
        'Only CSS colors',
        'Only the README file',
      ],
      correctIndex: 0,
      explanation: 'New or altered tables must have matching RLS policies, grants, and indexes.',
    },
  ],
  '519f4cae-d13d-4b18-87aa-495d9f2e0bff': [
    {
      id: 'q1',
      prompt: 'Where must authentication and authorization checks always run?',
      options: [
        'On the server before reading or mutating protected data',
        'Only in client-side React components',
        'Only in CSS',
      ],
      correctIndex: 0,
      explanation: 'Attackers can bypass browser checks, so authentication and authorization must run on the server.',
    },
    {
      id: 'q2',
      prompt: 'How should authoritative values like user roles or permissions be obtained?',
      options: [
        'Derived on the server from a verified session and database role record',
        'Accepted from hidden form inputs sent by the browser',
        'Read from URL query parameters',
      ],
      correctIndex: 0,
      explanation: 'Never trust client-supplied roles or user IDs; derive them from the server session.',
    },
  ],
  'c49a0b11-e9d6-47d1-92f7-c9d4d5877a18': [
    {
      id: 'q1',
      prompt: 'What role should public signup always assign?',
      options: ['student (the lowest-privilege role)', 'instructor', 'admin'],
      correctIndex: 0,
      explanation: 'Public signups always create a student account following the principle of least privilege.',
    },
    {
      id: 'q2',
      prompt: 'How should an admin console prevent accidental self-lockout?',
      options: [
        'Block the active admin from suspending or demoting themselves',
        'Allow any user to promote themselves to admin',
        'Remove all role checks',
      ],
      correctIndex: 0,
      explanation: 'Blocking self-suspension and self-demotion prevents locking out all administrator access.',
    },
  ],
  '6398fddd-f681-4efe-b998-b22986895c84': [
    {
      id: 'q1',
      prompt: 'Which characters/patterns must be rejected when validating a ?next= redirect path?',
      options: [
        'Protocol-relative //, backslashes, and control characters',
        'Leading single slashes like /classroom',
        'Query parameters like ?tab=1',
      ],
      correctIndex: 0,
      explanation: 'Rejecting //, backslashes, and control characters and parsing against a fixed local origin prevents open redirects.',
    },
    {
      id: 'q2',
      prompt: 'How do SameSite=Lax cookies and Origin/Sec-Fetch-Site checks protect state-changing APIs?',
      options: [
        'They defend against Cross-Site Request Forgery (CSRF)',
        'They compress JSON payloads',
        'They speed up DNS lookups',
      ],
      correctIndex: 0,
      explanation: 'SameSite=Lax and same-origin header checks block cross-site CSRF requests.',
    },
  ],
  '4e7659a6-2e16-489a-8394-7bde2cfd2fc0': [
    {
      id: 'q1',
      prompt: 'What should NEVER be stored inside audit_events metadata?',
      options: [
        'Secrets, passwords, or raw session tokens',
        'The action name and target type',
        'The timestamp of the change',
      ],
      correctIndex: 0,
      explanation: 'Audit logs should record who did what and when, without storing secrets or raw tokens.',
    },
    {
      id: 'q2',
      prompt: 'Where should account suspension take effect?',
      options: [
        'Immediately at the session-context layer so suspended users are blocked on every protected route and API',
        'Only on the signup page',
        'Only after a manual server restart',
      ],
      correctIndex: 0,
      explanation: 'Checking suspension in session context immediately blocks suspended accounts across all protected endpoints.',
    },
  ],
  'e543c5e3-e9ed-4dac-b365-bbe2a74912ab': [
    {
      id: 'q1',
      prompt: 'What HTTP status code should a GET-only endpoint return when called with POST?',
      options: ['405 Method Not Allowed', '200 OK', '500 Internal Server Error'],
      correctIndex: 0,
      explanation: 'Unsupported HTTP methods should return 405 Method Not Allowed cleanly.',
    },
    {
      id: 'q2',
      prompt: 'Which Cache-Control header is appropriate for private or assistant API responses?',
      options: ['no-store', 'public, max-age=31536000', 'immutable'],
      correctIndex: 0,
      explanation: 'Private or dynamic assistant responses should use Cache-Control: no-store.',
    },
  ],
  'c387516d-9ffd-4816-9c5c-88d6fd823512': [
    {
      id: 'q1',
      prompt: 'Why enforce a maximum request body size before parsing JSON?',
      options: [
        'To prevent oversized payloads from exhausting server memory',
        'To allow invalid JSON syntax',
        'To bypass schema validation',
      ],
      correctIndex: 0,
      explanation: 'Checking payload size before JSON.parse protects the server from oversized-body abuse.',
    },
    {
      id: 'q2',
      prompt: 'Why should an API rate limiter use x-real-ip before x-forwarded-for?',
      options: [
        'Clients can spoof x-forwarded-for headers, whereas the edge sets x-real-ip',
        'x-real-ip disables rate limiting',
        'x-forwarded-for is only for CSS files',
      ],
      correctIndex: 0,
      explanation: 'Using the edge-provided x-real-ip prevents clients from bypassing rate limits with fake X-Forwarded-For headers.',
    },
  ],
  'd537ae5d-36a4-49ea-bb45-5f6786758a9b': [
    {
      id: 'q1',
      prompt: 'Which HTTP status code matches an unauthenticated request vs. an authenticated user lacking permission?',
      options: [
        '401 Unauthorized for unauthenticated; 403 Forbidden for lacking permission',
        '200 for both',
        '404 for unauthenticated; 500 for lacking permission',
      ],
      correctIndex: 0,
      explanation: '401 indicates missing authentication; 403 indicates authenticated but forbidden.',
    },
    {
      id: 'q2',
      prompt: 'Where should detailed SQL or internal errors be recorded?',
      options: [
        'In server-side logs, while returning calm, generic messages to the caller',
        'Inside public API error responses',
        'In the page title',
      ],
      correctIndex: 0,
      explanation: 'Logging diagnostics on the server avoids leaking internal state to callers.',
    },
  ],
  '875b7ddd-ddd7-467e-aa8c-c847de2343b9': [
    {
      id: 'q1',
      prompt: 'Why should a webhook sender disable HTTP redirects (redirect: "error")?',
      options: [
        'To prevent a public URL from redirecting the server to an internal/private address (SSRF)',
        'To allow HTTP instead of HTTPS',
        'To skip HMAC signing',
      ],
      correctIndex: 0,
      explanation: 'Disabling redirects prevents an attacker from bypassing initial URL validation via a 302 redirect to localhost.',
    },
    {
      id: 'q2',
      prompt: 'Why does a signed webhook include both a timestamp and a unique event ID?',
      options: [
        'So receivers can reject stale deliveries (e.g. >5 minutes) and deduplicate retries',
        'To shorten the secret below 32 characters',
        'To make timingSafeEqual unnecessary',
      ],
      correctIndex: 0,
      explanation: 'Timestamp + event ID + HMAC signature protect against tampering and replay attacks.',
    },
  ],
};

export function getPublicQuizQuestions(lessonId: string): PublicQuizQuestion[] {
  return (LESSON_QUIZZES[lessonId] ?? []).map(({ id, prompt, options }) => ({
    id,
    prompt,
    options,
  }));
}

export function gradeLessonQuiz(
  lessonId: string,
  answers: Record<string, number>,
): QuizCheckResult | null {
  const questions = LESSON_QUIZZES[lessonId];
  if (!questions) return null;

  let score = 0;
  const results = questions.map(q => {
    const raw = answers[q.id];
    const selectedIndex =
      typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < q.options.length
        ? raw
        : null;
    const correct = selectedIndex === q.correctIndex;
    if (correct) score += 1;
    return {
      id: q.id,
      selectedIndex,
      correctIndex: q.correctIndex,
      correct,
      explanation: q.explanation,
    };
  });

  return { score, total: questions.length, results };
}
