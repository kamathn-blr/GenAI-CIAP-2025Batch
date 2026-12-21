# CodeGenerator ⚡

A clean, modern web application that turns natural language English prompts into production-quality code, allows in-place editing, separate refinement prompts on existing code, and one-click AI code verification with feedback.

---

## 🚀 Quick Start (How to Run)

### 1. Install Dependencies
```bash
npm install
```

### 2. Add your Groq API Key
Open [`.env`](.env) in the project root:
```env
GROQ_API_KEY=gsk_...
```
> Get a free API key instantly at [console.groq.com/keys](https://console.groq.com/keys). Groq is completely free, blazingly fast (~400 tokens/sec), and has no high-demand 503 limits.

*(You can also use a `GEMINI_API_KEY` if preferred; Groq takes priority if both are set).*

### 3. Start the Project
```bash
npm run dev
```

Open your browser and navigate to:
👉 **http://localhost:3000**

---

## 🛠️ Features

- **Multi-Language Generation**: Python (default), JavaScript, TypeScript, Java, C++, C, SQL, and Go.
- **In-Place Code Editing**: Click "Edit code" or click directly inside the editor to edit code manually with synchronized line numbers and tab indentation support.
- **Verify Code Action & Feedback**:
  - Whenever code is edited manually, an animated **Verify Code** button appears in the title bar.
  - Clicking **Verify Code** prompts the AI to audit the code for syntax validity, runtime bugs, security risks, and edge cases.
  - The AI fixes any detected issues and renders a dedicated **Code Verification & Quality Feedback** card with its findings.
- **Refine & Update Available Code**:
  - Once code is available, a dedicated update panel activates with quick-action chips (e.g. *Add Error Handling*, *Optimize Performance*, *Make Asynchronous*, *Add Unit Tests*).
  - Users can enter a separate prompt to modify and extend the existing code without starting from scratch.
- **Dependencies & Install Command**: Displays external libraries needed with a one-click copy install command (`pip install ...`, `npm install ...`, etc.).
- **Code Editor Panel**: Syntax highlighting, line numbers, one-click copy to clipboard, and file download.
- **Light & Dark Theme**: Sleek indigo & navy aesthetic with auto-detection and manual toggle.

---

## 📦 Build for Production

```bash
npm run build
```
