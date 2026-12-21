# Reportify AI 🚀

An AI-powered document generation platform that helps users create professional reports and download them in PDF and DOCX formats.

## ✨ Features

- AI-powered report generation
- Custom report titles and categories
- PDF document generation and download
- DOCX document generation and download
- Responsive and user-friendly interface
- Secure backend API integration

## 🛠️ Tech Stack

**Frontend**

- React.js
- Vite
- CSS

**Backend**

- Node.js
- Express.js
- Google Gemini API
- PDFKit
- DOCX

**Deployment**

- Frontend: Vercel
- Backend: Render
- Version Control: GitHub

## 🌐 Live Application

[Open Reportify AI](https://frontend-pi-pearl-32.vercel.app/)

## 📂 Project Structure

pdf-doc-generator/
├── frontend/
├── backend/
├── .gitignore
└── README.md

## ⚙️ Run Locally

1. Clone the repository:

   git clone https://github.com/mohanshichhabra-ops/reportify.AI-mohanshi.git

2. Install frontend dependencies:

   cd frontend
   npm install

3. Install backend dependencies:

   cd ../backend
   npm install

4. Configure environment variables in backend/.env.

5. Start the backend:

   npm run dev

6. Start the frontend in another terminal:

   cd frontend
   npm run dev

## 🔐 Environment Variables

Configure these variables in backend/.env:

- GEMINI_API_KEY
- REPORTIFY_API_KEY

Configure this variable in frontend/.env:

- VITE_API_BASE_URL

Never commit actual API keys or secrets.

## 👩‍💻 Developer

Created by Mohanshi Jain.

---

⭐ If you find this project interesting, consider starring the repository!
