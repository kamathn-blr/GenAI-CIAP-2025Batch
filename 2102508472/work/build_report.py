from docx import Document
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.style import WD_STYLE_TYPE

out='outputs/Regex_Studio_CIA-P_Report.docx'
doc=Document()
sec=doc.sections[0]
sec.page_width=Inches(8.27); sec.page_height=Inches(11.69)
sec.top_margin=Inches(.62); sec.bottom_margin=Inches(.62)
sec.left_margin=Inches(.72); sec.right_margin=Inches(.72)
sec.header_distance=Inches(.25); sec.footer_distance=Inches(.25)

styles=doc.styles
normal=styles['Normal']
normal.font.name='Cambria'; normal.font.size=Pt(11); normal.font.color.rgb=None
normal._element.rPr.rFonts.set(qn('w:eastAsia'),'Cambria')
normal.paragraph_format.line_spacing=1.0
normal.paragraph_format.space_after=Pt(5)
normal.paragraph_format.widow_control=True
for stylename in ['Title','Heading 1']:
    st=styles[stylename]
    st.font.name='Cambria'; st._element.rPr.rFonts.set(qn('w:eastAsia'),'Cambria')
    st.font.color.rgb=None
    st.paragraph_format.line_spacing=1.0
styles['Title'].font.size=Pt(12); styles['Title'].font.bold=True
styles['Title'].paragraph_format.space_after=Pt(5)
styles['Heading 1'].font.size=Pt(12); styles['Heading 1'].font.bold=True
styles['Heading 1'].paragraph_format.space_before=Pt(7)
styles['Heading 1'].paragraph_format.space_after=Pt(2)
styles['Heading 1'].paragraph_format.keep_with_next=True

def add_para(text):
    p=doc.add_paragraph(style='Normal'); p.paragraph_format.keep_together=True
    p.add_run(text)
    return p

t=doc.add_paragraph(style='Title'); t.alignment=WD_ALIGN_PARAGRAPH.CENTER
t.add_run('Regular Expression Generator and Tester')
p=doc.add_paragraph(style='Normal'); p.alignment=WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after=Pt(6)
r=p.add_run('CIA-P  |  BTIN337'); r.bold=True

sections=[
('1. Abstract',[
'Regex Studio is an accessible web application for creating, testing, and understanding JavaScript regular expressions. It combines a live tester, reusable pattern recipes, match highlighting, replacement preview, and optional Gemini-powered pattern generation. The project also exposes JSON API endpoints for external integrations and webhook notifications. Its interface uses a high-contrast monochrome design with keyboard navigation, visible focus, screen-reader announcements, and reduced-motion support.'
]),
('2. Methodology',[
'The application is built with HTML, CSS, and browser JavaScript, with Node.js serverless functions for API operations. Users can choose a recipe or enter a pattern and flags; matching and replacement preview run in a Web Worker so the interface remains responsive. A 700 ms execution limit terminates slow client-side matching. For AI assistance, the browser sends only the user’s description to a server endpoint, which calls Gemini Flash-Lite using a server-side environment variable and validates the returned pattern before responding. Test text stays in the browser during the interactive workflow.',
'The same project provides versioned endpoints for authenticated generation, regex testing, and generate-and-notify events. Requests and responses use JSON; the API documentation describes request bodies, response shapes, status codes, authentication, and webhook delivery.'
]),
('3. API Discussion',[
'The API includes POST /api/v1/generate, POST /api/v1/regex-test, and POST /api/v1/generate-and-notify. Versioned routes require Authorization: Bearer <APP_API_KEY>. Generation accepts a description of 1–1,000 characters. Regex testing accepts a pattern of up to 500 characters, text up to 100,000 characters, and returns at most 1,000 matches. The webhook route can POST a regex.generated JSON event to a supplied public HTTPS URL and reports the receiver’s HTTP status. POST /api/webhooks/echo is provided as a sample receiver. The website playground uses POST /api/generate, which is rate-limited to 12 requests per minute per client IP. Responses use standard HTTP status codes, including 400, 401, 405, 429, 502, and 503.'
]),
]
for h,paras in sections:
    doc.add_paragraph(h,style='Heading 1')
    for x in paras: add_para(x)

doc.add_page_break()
for h,paras in [
('4. Safety Utilised',[
'Secrets are read from server-side environment variables and excluded from deployment uploads; they are not embedded in browser code. API keys are compared using SHA-256 digests with a timing-safe comparison. Authenticated API requests are rejected when the key is missing or invalid. Input validation limits description, pattern, and test-text sizes; malformed patterns receive a client error. Public AI generation has a per-instance rate limit. Webhook targets must use HTTPS and reject localhost and loopback addresses; delivery has a five-second timeout. Browser security headers include a Content Security Policy, frame denial, MIME sniffing protection, a strict referrer policy, and restricted browser permissions. The interactive tester isolates matching in a terminable worker. These protections reduce common risks but do not replace production monitoring, distributed rate limiting, or security review.'
]),
('5. Conclusion and Future Scope',[
'Regex Studio brings pattern authoring, testing, AI assistance, and documented API access into one small application. Its worker-based tester, server-side Gemini call, API-key checks, and JSON webhook flow establish a practical foundation for safe integration. The project is deployed on Vercel. Gemini generation and protected integrations require GEMINI_API_KEY and APP_API_KEY to be configured in the deployment environment before those services can operate.',
'Future work can add persistent user pattern collections, shared rate limiting, webhook signature verification and retry queues, richer API usage reporting, and additional accessibility testing. Further hardening should include automated security checks and review of API-side regular-expression execution for expensive patterns.'
])]:
    doc.add_paragraph(h,style='Heading 1')
    for x in paras: add_para(x)

# Keep metadata generic.
doc.core_properties.title='Regular Expression Generator and Tester CIA-P Report'
doc.core_properties.subject='BTIN337 project report'
doc.core_properties.author=''
doc.core_properties.last_modified_by=''
doc.save(out)
print(out)
