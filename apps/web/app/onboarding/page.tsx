'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch } from '@/lib/auth-client';
import { API_BASE } from '@/lib/api';

const CATEGORIES = [
  { id: 'fashion', label: 'Fashion & Apparel', icon: '👗' },
  { id: 'beauty', label: 'Beauty & Skincare', icon: '💄' },
  { id: 'electronics', label: 'Electronics & Gadgets', icon: '📱' },
  { id: 'home', label: 'Home & Kitchen', icon: '🏠' },
  { id: 'sports', label: 'Sports & Outdoors', icon: '⚽' },
  { id: 'toys', label: 'Toys & Hobbies', icon: '🎮' },
  { id: 'food', label: 'Food & Beverages', icon: '🍔' },
  { id: 'other', label: 'Other', icon: '📦' },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [category, setCategory] = useState('');
  const [productName, setProductName] = useState('');
  const [productDesc, setProductDesc] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const handleFinish = async () => {
    setIsGenerating(true);
    // Save onboarding state via API
    try {
      await authFetch(`${API_BASE}/api/auth/onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, productName, productDesc }),
      });
    } catch { /* non-critical */ }
    // Navigate to the studio with initial product data
    router.push(`/?product=${encodeURIComponent(productName)}&category=${category}&desc=${encodeURIComponent(productDesc)}`);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="w-full max-w-lg p-8 space-y-6">
        {/* Progress bar */}
        <div className="flex items-center gap-2 mb-8">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex-1 flex items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  s <= step ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-500'
                }`}
              >
                {s}
              </div>
              {s < 3 && (
                <div className={`flex-1 h-0.5 mx-2 ${s < step ? 'bg-blue-600' : 'bg-gray-800'}`} />
              )}
            </div>
          ))}
        </div>

        {/* Step 1: Choose category */}
        {step === 1 && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-6 space-y-4">
            <h2 className="text-xl font-bold text-white">What do you sell?</h2>
            <p className="text-sm text-gray-400">Choose your product category to help us tailor video styles.</p>
            <div className="grid grid-cols-2 gap-3">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => { setCategory(cat.id); setStep(2); }}
                  className="flex items-center gap-3 p-3 bg-gray-800 hover:bg-gray-700 border border-gray-700 hover:border-blue-500 rounded-lg text-left transition-all"
                >
                  <span className="text-2xl">{cat.icon}</span>
                  <span className="text-sm text-gray-200">{cat.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Product details */}
        {step === 2 && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-6 space-y-4">
            <h2 className="text-xl font-bold text-white">Tell us about your product</h2>
            <p className="text-sm text-gray-400">The more details you provide, the better your video will be.</p>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Product Name</label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className="w-full px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="e.g. Wireless Bluetooth Earbuds"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Key Selling Points
              </label>
              <textarea
                value={productDesc}
                onChange={(e) => setProductDesc(e.target.value)}
                rows={3}
                className="w-full px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                placeholder="What makes this product special? Key features, benefits, target audience..."
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setStep(1)}
                className="flex-1 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 font-medium rounded-lg border border-gray-700 transition-colors"
              >
                Back
              </button>
              <button
                onClick={() => setStep(3)}
                disabled={!productName.trim()}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Ready */}
        {step === 3 && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-6 space-y-4 text-center">
            <div className="text-5xl mb-2">🚀</div>
            <h2 className="text-xl font-bold text-white">You&apos;re all set!</h2>
            <p className="text-sm text-gray-400">
              We&apos;ll generate your first AI-powered video for{' '}
              <span className="text-blue-400 font-medium">{productName || 'your product'}</span>.
            </p>

            <div className="bg-gray-800 rounded-lg p-4 text-left text-sm text-gray-300 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-green-400">✓</span> AI script generation
              </div>
              <div className="flex items-center gap-2">
                <span className="text-green-400">✓</span> Visual storyboard creation
              </div>
              <div className="flex items-center gap-2">
                <span className="text-green-400">✓</span> Automatic video composition
              </div>
              <div className="flex items-center gap-2">
                <span className="text-green-400">✓</span> BGM & voiceover
              </div>
              <div className="flex items-center gap-2">
                <span className="text-green-400">✓</span> Compliance check
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setStep(2)}
                className="flex-1 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 font-medium rounded-lg border border-gray-700 transition-colors"
              >
                Back
              </button>
              <button
                onClick={handleFinish}
                disabled={isGenerating}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
              >
                {isGenerating ? 'Starting...' : 'Create My First Video'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
