import * as React from 'react';

export default function Custom500() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-800">500 - Internal Server Error</h1>
        <p className="mt-4 text-gray-600">Something went wrong. Please try again later.</p>
      </div>
    </div>
  );
}
