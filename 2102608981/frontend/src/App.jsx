import { useState } from "react";
import "./App.css";

// Backend URL
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

function App() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Academic Report");
  const [content, setContent] = useState("");
  const [generated, setGenerated] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  // Generate report preview manually
  const generateReport = () => {
    if (!title.trim() || !content.trim()) {
      alert("Please enter a title and report content.");
      return;
    }

    setGenerated(true);
  };

  // Generate report using AI
  const generateWithAI = async () => {
    if (!title.trim()) {
      alert("Please enter a report title or topic first.");
      return;
    }

    try {
      setAiLoading(true);
      setGenerated(false);

      const response = await fetch(`${API_BASE_URL}/api/generate-ai-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          category,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "AI generation failed");
      }

      setContent(data.content);
      setGenerated(true);
    } catch (error) {
      console.error("AI Generation Error:", error);
      alert(error.message || "Unable to generate report using AI.");
    } finally {
      setAiLoading(false);
    }
  };

  // PDF Download
  const downloadPDF = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/generate-pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          category,
          content,
        }),
      });

      if (!response.ok) {
        throw new Error("PDF generation failed");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = "Reportify-AI-Report.pdf";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("PDF Error:", error);
      alert("Unable to download PDF. Please try again.");
    }
  };

  // DOCX Download
  const downloadDOCX = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/generate-docx`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          category,
          content,
        }),
      });

      if (!response.ok) {
        throw new Error("DOCX generation failed");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = "Reportify-AI-Report.docx";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("DOCX Error:", error);
      alert("Unable to download DOCX. Please try again.");
    }
  };

  return (
    <div className="app">
      <header className="navbar">
        <div className="brand">
          <div className="brand-icon">R</div>
          Reportify <span className="ai">AI</span>
        </div>

        <nav>
          <a href="#home">Home</a>
          <a href="#workspace">Create Report</a>
        </nav>

        <button className="nav-button">AI Document Studio</button>
      </header>

      <section className="hero" id="home">
        <div className="eyebrow">YOUR INTELLIGENT DOCUMENT ASSISTANT</div>

        <h1>
          Turn your ideas into <span>beautiful reports.</span>
        </h1>

        <p>
          Create professional documents in seconds. Write your content, preview
          your report and download it.
        </p>

        <a href="#workspace" className="hero-button">
          Create your report →
        </a>
      </section>

      <main className="workspace" id="workspace">
        <div className="section-heading">
          <div>
            <div className="eyebrow">DOCUMENT GENERATOR</div>
            <h2>Create your document</h2>
            <p>Enter your details to generate a professional report.</p>
          </div>

          <span className="status">● Ready to create</span>
        </div>

        <div className="editor-grid">
          <section className="input-panel">
            <label>Document Title</label>

            <input
              type="text"
              placeholder="e.g. Artificial Intelligence in Education"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setGenerated(false);
              }}
            />

            <label>Document Category</label>

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setGenerated(false);
              }}
            >
              <option>Academic Report</option>
              <option>Business Report</option>
              <option>Project Report</option>
              <option>Research Paper</option>
              <option>Meeting Report</option>
            </select>

            <button
              className="generate-button"
              onClick={generateWithAI}
              disabled={aiLoading}
            >
              {aiLoading
                ? "✦ Generating with AI..."
                : "✦ Generate Report with AI"}
            </button>

            <label>Enter Your Content</label>

            <textarea
              rows="12"
              placeholder="Write or paste your content here..."
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setGenerated(false);
              }}
            />

            <div className="word-count">
              {content.trim() ? content.trim().split(/\s+/).length : 0} words
            </div>

            <button className="generate-button" onClick={generateReport}>
              ✦ Generate Report Preview
            </button>
          </section>

          <section className="preview-panel">
            <div className="preview-top">
              <div>
                <div className="eyebrow">LIVE DOCUMENT</div>
                <h3>Document Preview</h3>
              </div>

              <span className="file-label">PREVIEW</span>
            </div>

            {generated ? (
              <>
                <div className="document">
                  <div className="document-brand">REPORTIFY AI</div>

                  <h2>{title}</h2>

                  <div className="document-category">{category}</div>

                  <hr />

                  <h3>Report Content</h3>

                  <p>{content}</p>

                  <div className="document-footer">
                    Generated with Reportify AI
                  </div>
                </div>

                <div className="download-buttons">
                  <button className="pdf-button" onClick={downloadPDF}>
                    ↓ Download PDF
                  </button>

                  <button className="docx-button" onClick={downloadDOCX}>
                    ↓ Download DOCX
                  </button>
                </div>
              </>
            ) : (
              <div className="empty-preview">
                <div className="file-icon">▤</div>

                <h3>Your document will appear here</h3>

                <p>
                  Add your title and content, then click Generate Report
                  Preview.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      <footer>
        <div className="brand">
          <div className="brand-icon">R</div>
          Reportify AI
        </div>

        <p>Transforming content into professional documents.</p>

        <span>© 2026 Reportify AI</span>
      </footer>
    </div>
  );
}

export default App;
