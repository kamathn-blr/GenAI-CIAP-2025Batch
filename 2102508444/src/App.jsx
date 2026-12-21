import React, { useState } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import Composer from './components/Composer';
import CodeViewer from './components/CodeViewer';
import UpdateComposer from './components/UpdateComposer';
import ResultCards from './components/ResultCards';
import Toast from './components/Toast';
import { useTheme } from './hooks/useTheme';

export default function App() {
  const { isDark, toggleTheme } = useTheme();

  const [prompt, setPrompt] = useState('');
  const [language, setLanguage] = useState('python');
  const [generatedCode, setGeneratedCode] = useState('');
  const [explanation, setExplanation] = useState('');
  const [feedback, setFeedback] = useState('');
  const [dependencies, setDependencies] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState('idle'); // 'idle' | 'verified' | 'mismatch'
  const [correctedCode, setCorrectedCode] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
  };

  // 1. Initial Code Generation
  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || trimmed.length < 5) {
      showToast('Please enter a description with at least 5 characters.', 'error');
      return;
    }
    if (trimmed.length > 2000) {
      showToast('Prompt exceeds maximum limit of 2000 characters.', 'error');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'generate',
          prompt: trimmed,
          language,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 429) {
          const retryAfter = response.headers.get('Retry-After');
          const waitMsg = retryAfter ? ` in ${retryAfter}s` : ' in a minute';
          showToast(`Rate limit reached, try again${waitMsg}.`, 'error');
        } else if (response.status === 503) {
          showToast('The AI service is experiencing high demand. Please try again in a few moments.', 'error');
        } else {
          const msg = data?.error?.message || 'Server error occurred while generating code.';
          showToast(msg, 'error');
        }
        setIsLoading(false);
        return;
      }

      setGeneratedCode(data.code || '');
      setExplanation(data.explanation || '');
      setFeedback('');
      setIsVerified(false);
      setVerificationStatus('idle');
      setCorrectedCode('');
      setDependencies(Array.isArray(data.dependencies) ? data.dependencies : []);

      if (!data.code && data.explanation) {
        showToast('Non-programming request detected. See note below.', 'info');
      } else {
        showToast('Code generated successfully!', 'success');
      }
    } catch (err) {
      showToast('Network error: Could not reach the code generation server.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Update / Refine Available Code
  const handleUpdate = async (updatePromptText) => {
    if (!generatedCode || !generatedCode.trim()) {
      showToast('No available code to update. Generate code first.', 'error');
      return;
    }

    setIsUpdating(true);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'update',
          prompt: updatePromptText,
          existing_code: generatedCode,
          language,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const msg = data?.error?.message || 'Error occurred while updating code.';
        showToast(msg, 'error');
        setIsUpdating(false);
        return;
      }

      setGeneratedCode(data.code || generatedCode);
      if (data.explanation) setExplanation(data.explanation);
      if (Array.isArray(data.dependencies)) setDependencies(data.dependencies);
      setFeedback('');
      setIsVerified(false);
      setVerificationStatus('idle');
      setCorrectedCode('');
      showToast('Code successfully updated with your modifications!', 'success');
    } catch (err) {
      showToast('Network error while requesting code update.', 'error');
    } finally {
      setIsUpdating(false);
    }
  };

  // 3. Verify & Audit Code against Prompt Requirement & Logic
  const handleVerify = async (codeToVerify) => {
    const targetCode = codeToVerify || generatedCode;
    if (!targetCode || !targetCode.trim()) {
      showToast('No code available to verify.', 'error');
      return;
    }

    setIsVerifying(true);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'verify',
          prompt: prompt.trim(), // Send the original task prompt so the AI can verify logic against it!
          existing_code: targetCode,
          language,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const msg = data?.error?.message || 'Error occurred while verifying code.';
        showToast(msg, 'error');
        setIsVerifying(false);
        return;
      }

      const isValid = data.is_valid !== false && data.status === 'verified';
      setVerificationStatus(isValid ? 'verified' : 'mismatch');
      setIsVerified(isValid);

      if (data.feedback) {
        setFeedback(data.feedback);
      }
      if (data.explanation) {
        setExplanation(data.explanation);
      }
      if (Array.isArray(data.dependencies)) {
        setDependencies(data.dependencies);
      }

      if (!isValid) {
        // Logic mismatch detected: save the corrected code
        if (data.code && data.code.trim()) {
          setCorrectedCode(data.code);
        }
        showToast('Logic mismatch detected: Code does not fulfill the prompt requirement.', 'error');
      } else {
        setCorrectedCode('');
        // If code was verified with minor syntax improvements, apply it
        if (data.code && data.code.trim()) {
          setGeneratedCode(data.code);
        }
        showToast('Code verified: logic matches prompt and is bug-free!', 'success');
      }
    } catch (err) {
      showToast('Network error while verifying code.', 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  // 4. Apply Corrected Code
  const handleApplyFix = () => {
    if (correctedCode && correctedCode.trim()) {
      setGeneratedCode(correctedCode);
      setVerificationStatus('verified');
      setIsVerified(true);
      setCorrectedCode('');
      showToast('Applied corrected code successfully!', 'success');
    }
  };

  const isBusy = isLoading || isUpdating || isVerifying;
  const hasAvailableCode = Boolean(generatedCode && generatedCode.trim());

  return (
    <div className="app-container">
      <Header isDark={isDark} toggleTheme={toggleTheme} />

      <main className="main-content">
        <Hero />

        <div className="workspace-grid">
          {/* Left Column: Input Composer */}
          <Composer
            prompt={prompt}
            setPrompt={setPrompt}
            language={language}
            setLanguage={setLanguage}
            onGenerate={handleGenerate}
            isLoading={isBusy}
          />

          {/* Right Column: Code Viewer, Update Composer & Results */}
          <div className="code-panel-container">
            <CodeViewer
              code={generatedCode}
              setCode={setGeneratedCode}
              language={language}
              isLoading={isLoading}
              isVerifying={isVerifying}
              onVerify={handleVerify}
              isVerified={isVerified}
              verificationStatus={verificationStatus}
              correctedCode={correctedCode}
              onApplyFix={handleApplyFix}
              onCopySuccess={(msg) => showToast(msg, 'success')}
            />

            {/* Refinement / Update Prompt on Available Code */}
            <UpdateComposer
              onUpdate={handleUpdate}
              isUpdating={isUpdating}
              hasAvailableCode={hasAvailableCode}
            />

            {/* Results, Feedback & Dependencies */}
            <ResultCards
              feedback={feedback}
              explanation={explanation}
              dependencies={dependencies}
              language={language}
              verificationStatus={verificationStatus}
              correctedCode={correctedCode}
              onApplyFix={handleApplyFix}
              onNotify={(msg) => showToast(msg, 'success')}
            />
          </div>
        </div>
      </main>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
