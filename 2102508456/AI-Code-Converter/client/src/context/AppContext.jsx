import React, { createContext, useContext, useReducer, useCallback, useRef } from 'react';

const AppContext = createContext(null);

const initialState = {
  sourceLang: 'java',
  targetLang: 'python',
  sourceCode: '',
  convertedCode: '',
  isConverting: false,
  isExplaining: false,
  isOptimizing: false,
  explanation: null,
  optimization: null,
  error: null,
  successMsg: null,
  history: [],
};

function appReducer(state, action) {
  switch (action.type) {
    case 'SET_SOURCE_LANG':
      return { ...state, sourceLang: action.payload };
    case 'SET_TARGET_LANG':
      return { ...state, targetLang: action.payload };
    case 'SET_SOURCE_CODE':
      return { ...state, sourceCode: action.payload };
    case 'SET_CONVERTED_CODE':
      return { ...state, convertedCode: action.payload };
    case 'SWAP_LANGUAGES': {
      const newSourceCode = state.convertedCode || state.sourceCode;
      return {
        ...state,
        sourceLang: state.targetLang,
        targetLang: state.sourceLang,
        sourceCode: newSourceCode,
        convertedCode: '',
        explanation: null,
        optimization: null,
        error: null,
      };
    }
    case 'SET_CONVERTING':
      return { ...state, isConverting: action.payload, error: null };
    case 'SET_EXPLAINING':
      return { ...state, isExplaining: action.payload };
    case 'SET_OPTIMIZING':
      return { ...state, isOptimizing: action.payload };
    case 'SET_EXPLANATION':
      return { ...state, explanation: action.payload };
    case 'SET_OPTIMIZATION':
      return { ...state, optimization: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload, isConverting: false, isExplaining: false, isOptimizing: false };
    case 'SET_SUCCESS':
      return { ...state, successMsg: action.payload };
    case 'CLEAR_SUCCESS':
      return { ...state, successMsg: null };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    case 'CLEAR_EDITORS':
      return { ...state, sourceCode: '', convertedCode: '', explanation: null, optimization: null, error: null };
    case 'SET_HISTORY':
      return { ...state, history: action.payload };
    case 'LOAD_FROM_HISTORY':
      return {
        ...state,
        sourceLang: action.payload.sourceLang,
        targetLang: action.payload.targetLang,
        sourceCode: action.payload.sourceCode,
        convertedCode: action.payload.convertedCode,
        explanation: null,
        optimization: null,
        error: null,
      };
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const sessionReadyRef = useRef(false);

  const ensureSession = useCallback(async (forceRefresh = false) => {
    if (sessionReadyRef.current && !forceRefresh) return;
    const res = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
    });
    if (res.ok) {
      sessionReadyRef.current = true;
    }
  }, []);

  const apiRequest = useCallback(async (endpoint, method = 'GET', body = null) => {
    if (!endpoint.startsWith('/api/health') && !endpoint.startsWith('/api/auth/session')) {
      await ensureSession();
    }

    const userApiKey = localStorage.getItem('gemini_api_key');
    const headers = {
      'Content-Type': 'application/json',
    };
    if (userApiKey) {
      headers['x-gemini-key'] = userApiKey;
    }
    const options = {
      method,
      headers,
      credentials: 'include',
    };
    if (body) options.body = JSON.stringify(body);

    let response = await fetch(endpoint, options);
    if (response.status === 401 && !endpoint.startsWith('/api/auth/session')) {
      sessionReadyRef.current = false;
      await ensureSession(true);
      response = await fetch(endpoint, options);
    }

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || `Request failed with status ${response.status}`);
    }

    return data;
  }, [ensureSession]);

  return (
    <AppContext.Provider value={{ state, dispatch, apiRequest }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
