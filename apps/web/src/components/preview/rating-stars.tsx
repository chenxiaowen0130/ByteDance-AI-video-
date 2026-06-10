'use client';

import { useState } from 'react';
import { feedbackApi } from '@/lib/api';

interface RatingStarsProps {
  scriptId: string | null;
  onRated?: (rating: number) => void;
}

export function RatingStars({ scriptId, onRated }: RatingStarsProps) {
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleRate = async (star: number) => {
    if (!scriptId || submitted) return;
    setRating(star);
    setSubmitted(true);
    try {
      await feedbackApi.rate(scriptId, star);
      onRated?.(star);
    } catch {
      setError('Failed to submit');
      setSubmitted(false);
    }
  };

  if (!scriptId) return null;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            onClick={() => handleRate(star)}
            onMouseEnter={() => !submitted && setHovered(star)}
            onMouseLeave={() => !submitted && setHovered(0)}
            disabled={submitted}
            className={`text-lg transition-colors ${
              submitted ? 'cursor-default' : 'cursor-pointer hover:scale-110'
            } ${
              (hovered || rating) >= star
                ? 'text-yellow-400'
                : 'text-gray-600'
            }`}
            title={`${star} star${star > 1 ? 's' : ''}`}
          >
            ★
          </button>
        ))}
      </div>
      {submitted && !error && (
        <p className="text-xs text-green-400">Thanks for your feedback!</p>
      )}
      {error && (
        <p className="text-xs text-red-400">{error}</p>
      )}
    </div>
  );
}
