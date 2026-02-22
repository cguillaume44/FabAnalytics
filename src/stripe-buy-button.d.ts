import type { HTMLAttributes } from 'react';

declare global {
  namespace JSX {
    interface IntrinsicElements {
      'stripe-buy-button': HTMLAttributes<HTMLElement> & {
        'buy-button-id'?: string;
        'publishable-key'?: string;
      };
    }
  }
}

export {};
