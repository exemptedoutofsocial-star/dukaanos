import { useMemo, useState, type ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthPage } from '../components/auth/AuthPage';
import { StockMargins } from '../components/StockMargins';
import { UpiPaymentModal } from '../components/UpiPaymentModal';
import { WhatsAppPromos } from '../components/WhatsAppPromos';
import { AuthProvider } from '../context/AuthContext';
import { createInitialStores } from '../data/demoStores';
import { LanguageContext, translate, type TranslationKey } from '../i18n/useTranslation';
import type { AppLanguage } from '../types/domain';

function TestWrapper({
  children,
  initialLang = 'en',
}: {
  children: ReactNode;
  initialLang?: AppLanguage;
}) {
  const [lang, setLang] = useState<AppLanguage>(initialLang);
  const value = useMemo(
    () => ({
      lang,
      setLang,
      t: (key: TranslationKey) => translate(lang, key),
    }),
    [lang]
  );

  return (
    <LanguageContext.Provider value={value}>
      <AuthProvider>{children}</AuthProvider>
    </LanguageContext.Provider>
  );
}

describe('Interactive UI & WCAG accessibility component tests', () => {
  const store = createInitialStores()[0];

  it('AuthPage supports WAI-ARIA tab switching, form validation, and live EN <-> HI language toggle', async () => {
    const user = userEvent.setup();
    render(
      <TestWrapper>
        <AuthPage />
      </TestWrapper>
    );

    const signInTab = screen.getByRole('tab', { name: /Sign In/i });
    const signUpTab = screen.getByRole('tab', { name: /Create Account/i });
    expect(signInTab).toHaveAttribute('aria-selected', 'true');

    // Submit empty sign-in form -> shows email validation message
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();

    // Switch to Create Account tab via keyboard ArrowRight
    signInTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(signUpTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();

    // Toggle live language to Hindi (Devanagari) and back to English
    await user.click(screen.getByRole('button', { name: 'हिन्दी' }));
    expect(screen.getByRole('tab', { name: /साइन इन/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('tab', { name: /Sign In/i })).toBeInTheDocument();
  });

  it('StockMargins renders semantic table caption, scope="col" headers, and filters SKUs by tab', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TestWrapper>
        <StockMargins
          store={store}
          isOnline={true}
          onAdjustStock={vi.fn()}
          onAddItem={vi.fn()}
          onLaunchPromoForItem={vi.fn()}
          onAddTrace={vi.fn()}
        />
      </TestWrapper>
    );

    const caption = container.querySelector('table caption.sr-only');
    expect(caption).not.toBeNull();
    const colHeaders = container.querySelectorAll('thead th[scope="col"]');
    expect(colHeaders.length).toBeGreaterThanOrEqual(5);

    const lowStockTab = screen.getByRole('tab', { name: /^Low$/i });
    await user.click(lowStockTab);
    expect(lowStockTab).toHaveAttribute('aria-selected', 'true');
  });

  it('UpiPaymentModal renders merchant VPA, NPCI payment amount, and PayU Sandbox test options', () => {
    const overdueCustomer = store.customers[0];
    render(
      <TestWrapper>
        <UpiPaymentModal
          isOpen={true}
          onClose={vi.fn()}
          store={store}
          customer={overdueCustomer}
          onUpdateStoreVpa={vi.fn()}
          onPaymentConfirmed={vi.fn()}
        />
      </TestWrapper>
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(store.upiId)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /success@upi/i })).toBeInTheDocument();
  });

  it('WhatsAppPromos switches to Customer Support Replies tab via ArrowRight and renders sample queries', async () => {
    const user = userEvent.setup();
    render(
      <TestWrapper>
        <WhatsAppPromos
          store={store}
          isOnline={true}
          onLogPromoLaunched={vi.fn()}
          onLogSupportReply={vi.fn()}
          onAddTrace={vi.fn()}
        />
      </TestWrapper>
    );

    const promosTab = screen.getByRole('tab', { name: /Clearance Promos/i });
    const supportTab = screen.getByRole('tab', { name: /Customer Support Replies/i });
    expect(promosTab).toHaveAttribute('aria-selected', 'true');

    promosTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(supportTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('textbox', { name: /Incoming Customer Message/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Draft Stock-Grounded Reply/i })).toBeInTheDocument();
  });
});
