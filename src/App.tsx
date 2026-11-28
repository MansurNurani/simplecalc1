/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Delete } from 'lucide-react';

type Operator = '+' | '-' | '*' | '/';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

const OPERATOR_SYMBOLS: Record<Operator, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

function toPersianDigits(value: string): string {
  return value.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]).replace(/\./g, '٫');
}

function formatDisplayNumber(raw: string): string {
  if (raw === 'Error') return 'خطا';
  if (raw === 'DivideByZero') return 'تقسیم بر صفر مجاز نیست';

  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [intPart, decPart] = unsigned.split('.');

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  const combined =
    decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;

  return toPersianDigits(isNegative ? `-${combined}` : combined);
}

function compute(a: number, b: number, op: Operator): number | 'DivideByZero' {
  let result: number;
  switch (op) {
    case '+':
      result = a + b;
      break;
    case '-':
      result = a - b;
      break;
    case '*':
      result = a * b;
      break;
    case '/':
      if (b === 0) return 'DivideByZero';
      result = a / b;
      break;
  }

  if (!Number.isFinite(result)) return 'DivideByZero';
  // Eliminate classic IEEE-754 floating-point drift (e.g. 0.1 + 0.2)
  return Number(result.toPrecision(12));
}

export default function App() {
  const [display, setDisplay] = useState<string>('0');
  const [storedValue, setStoredValue] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<Operator | null>(null);
  const [waitingForNext, setWaitingForNext] = useState<boolean>(false);
  const [lastOperation, setLastOperation] = useState<{
    op: Operator;
    operand: number;
  } | null>(null);
  const [expressionText, setExpressionText] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const isErrorState = display === 'Error' || display === 'DivideByZero';

  const handleClear = useCallback(() => {
    setDisplay('0');
    setStoredValue(null);
    setPendingOp(null);
    setWaitingForNext(false);
    setLastOperation(null);
    setExpressionText('');
  }, []);

  const handleDigit = useCallback(
    (digit: string) => {
      if (isErrorState) {
        setDisplay(digit);
        setStoredValue(null);
        setPendingOp(null);
        setWaitingForNext(false);
        setLastOperation(null);
        setExpressionText('');
        return;
      }

      if (waitingForNext) {
        setDisplay(digit);
        setWaitingForNext(false);
        return;
      }

      setDisplay((prev) => {
        if (prev === '0') return digit;
        if (prev.replace('-', '').replace('.', '').length >= 12) return prev;
        return prev + digit;
      });
    },
    [isErrorState, waitingForNext]
  );

  const handleDecimal = useCallback(() => {
    if (isErrorState) {
      setDisplay('0.');
      setStoredValue(null);
      setPendingOp(null);
      setWaitingForNext(false);
      setExpressionText('');
      return;
    }

    if (waitingForNext) {
      setDisplay('0.');
      setWaitingForNext(false);
      return;
    }

    setDisplay((prev) => (prev.includes('.') ? prev : `${prev}.`));
  }, [isErrorState, waitingForNext]);

  const handleBackspace = useCallback(() => {
    if (isErrorState) {
      handleClear();
      return;
    }

    if (waitingForNext) return;

    setDisplay((prev) => {
      if (prev.length <= 1 || (prev.length === 2 && prev.startsWith('-'))) {
        return '0';
      }
      return prev.slice(0, -1);
    });
  }, [handleClear, isErrorState, waitingForNext]);

  const handleToggleSign = useCallback(() => {
    if (isErrorState || display === '0') return;
    setDisplay((prev) => (prev.startsWith('-') ? prev.slice(1) : `-${prev}`));
  }, [display, isErrorState]);

  const handlePercent = useCallback(() => {
    if (isErrorState) return;
    const current = parseFloat(display);
    if (Number.isNaN(current)) return;

    let result: number;
    if (storedValue !== null && pendingOp && (pendingOp === '+' || pendingOp === '-')) {
      result = Number(((storedValue * current) / 100).toPrecision(12));
    } else {
      result = Number((current / 100).toPrecision(12));
    }
    setDisplay(String(result));
  }, [display, isErrorState, pendingOp, storedValue]);

  const handleOperator = useCallback(
    (nextOp: Operator) => {
      if (isErrorState) return;
      const current = parseFloat(display);
      if (Number.isNaN(current)) return;

      if (storedValue === null) {
        setStoredValue(current);
        setPendingOp(nextOp);
        setWaitingForNext(true);
        setLastOperation(null);
        setExpressionText(
          `${formatDisplayNumber(String(current))} ${OPERATOR_SYMBOLS[nextOp]}`
        );
        return;
      }

      if (waitingForNext && pendingOp) {
        setPendingOp(nextOp);
        setExpressionText(
          `${formatDisplayNumber(String(storedValue))} ${OPERATOR_SYMBOLS[nextOp]}`
        );
        return;
      }

      if (pendingOp) {
        const result = compute(storedValue, current, pendingOp);
        if (result === 'DivideByZero') {
          setDisplay('DivideByZero');
          setStoredValue(null);
          setPendingOp(null);
          setWaitingForNext(false);
          setExpressionText('');
          return;
        }
        setDisplay(String(result));
        setStoredValue(result);
        setPendingOp(nextOp);
        setWaitingForNext(true);
        setLastOperation(null);
        setExpressionText(
          `${formatDisplayNumber(String(result))} ${OPERATOR_SYMBOLS[nextOp]}`
        );
      }
    },
    [display, isErrorState, pendingOp, storedValue, waitingForNext]
  );

  const handleEquals = useCallback(() => {
    if (isErrorState) return;
    const current = parseFloat(display);
    if (Number.isNaN(current)) return;

    if (storedValue !== null && pendingOp) {
      const result = compute(storedValue, current, pendingOp);
      if (result === 'DivideByZero') {
        setDisplay('DivideByZero');
        setStoredValue(null);
        setPendingOp(null);
        setWaitingForNext(false);
        setExpressionText('');
        return;
      }

      setExpressionText(
        `${formatDisplayNumber(String(storedValue))} ${OPERATOR_SYMBOLS[pendingOp]} ${formatDisplayNumber(String(current))} =`
      );
      setDisplay(String(result));
      setLastOperation({ op: pendingOp, operand: current });
      setStoredValue(null);
      setPendingOp(null);
      setWaitingForNext(true);
      return;
    }

    if (lastOperation) {
      const result = compute(current, lastOperation.operand, lastOperation.op);
      if (result === 'DivideByZero') {
        setDisplay('DivideByZero');
        setLastOperation(null);
        setExpressionText('');
        return;
      }
      setExpressionText(
        `${formatDisplayNumber(String(current))} ${OPERATOR_SYMBOLS[lastOperation.op]} ${formatDisplayNumber(String(lastOperation.operand))} =`
      );
      setDisplay(String(result));
      setWaitingForNext(true);
    }
  }, [display, isErrorState, lastOperation, pendingOp, storedValue]);

  const handleCopyDisplay = useCallback(() => {
    if (isErrorState) return;
    navigator.clipboard?.writeText(formatDisplayNumber(display)).catch(() => {});
    setCopied(true);
  }, [display, isErrorState]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === '.' || e.key === '٫') {
        e.preventDefault();
        handleDecimal();
      } else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        handleOperator(e.key as Operator);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' || e.key === 'Delete') {
        e.preventDefault();
        handleClear();
      } else if (e.key === '%') {
        e.preventDefault();
        handlePercent();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleBackspace,
    handleClear,
    handleDecimal,
    handleDigit,
    handleEquals,
    handleOperator,
    handlePercent,
  ]);

  const formattedDisplay = formatDisplayNumber(display);
  const displayFontSizeClass =
    display === 'DivideByZero'
      ? 'text-xl sm:text-2xl'
      : formattedDisplay.length > 13
        ? 'text-2xl sm:text-3xl'
        : formattedDisplay.length > 9
          ? 'text-3xl sm:text-4xl'
          : 'text-4xl sm:text-5xl';

  const digitButtonClass =
    'h-14 sm:h-16 rounded-2xl bg-[#f7f7f5] hover:bg-[#ededeb] active:scale-[0.97] text-zinc-900 text-xl sm:text-2xl font-medium transition-all duration-150 select-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500';

  const utilityButtonClass =
    'h-14 sm:h-16 rounded-2xl bg-[#e9e9e5] hover:bg-[#dfdfda] active:scale-[0.97] text-zinc-700 text-lg sm:text-xl font-medium transition-all duration-150 select-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500';

  const getOperatorButtonClass = (op: Operator) => {
    const isActive = pendingOp === op && waitingForNext;
    return `h-14 sm:h-16 rounded-2xl text-xl sm:text-2xl font-medium transition-all duration-150 select-none flex items-center justify-center active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
      isActive
        ? 'bg-orange-600 text-white'
        : 'bg-[#e9e9e5] hover:bg-[#dfdfda] text-orange-600'
    }`;
  };

  return (
    <main className="min-h-screen w-full bg-[#f3f3f0] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[360px] sm:max-w-[380px] bg-white rounded-3xl border border-zinc-200/90 shadow-[0_18px_40px_-20px_rgba(24,24,27,0.12)] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4 px-1">
          <h1 className="text-sm font-semibold text-zinc-500">ماشین حساب</h1>
          <span
            className={`text-xs font-medium text-orange-600 transition-opacity duration-150 ${
              copied ? 'opacity-100' : 'opacity-0'
            }`}
            aria-live="polite"
          >
            کپی شد
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopyDisplay}
          title="برای کپی کردن عدد کلیک کنید"
          className="w-full text-left bg-[#f7f7f5] hover:bg-[#f1f1ee] rounded-2xl px-4 py-5 mb-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          dir="ltr"
        >
          <div className="h-6 text-sm text-zinc-500 font-normal tabular-nums truncate text-right">
            {expressionText}
          </div>
          <div
            className={`mt-1 font-semibold text-zinc-900 tabular-nums tracking-tight text-right truncate ${displayFontSizeClass}`}
          >
            {formattedDisplay}
          </div>
        </button>

        <div className="grid grid-cols-4 gap-2.5 sm:gap-3" dir="ltr">
          <button
            type="button"
            onClick={handleClear}
            aria-label="پاک کردن"
            className={utilityButtonClass}
          >
            C
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="حذف آخرین رقم"
            className={utilityButtonClass}
          >
            <Delete className="w-5 h-5" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={handlePercent}
            aria-label="درصد"
            className={utilityButtonClass}
          >
            ٪
          </button>
          <button
            type="button"
            onClick={() => handleOperator('/')}
            aria-label="تقسیم"
            className={getOperatorButtonClass('/')}
          >
            ÷
          </button>

          <button type="button" onClick={() => handleDigit('7')} className={digitButtonClass}>
            ۷
          </button>
          <button type="button" onClick={() => handleDigit('8')} className={digitButtonClass}>
            ۸
          </button>
          <button type="button" onClick={() => handleDigit('9')} className={digitButtonClass}>
            ۹
          </button>
          <button
            type="button"
            onClick={() => handleOperator('*')}
            aria-label="ضرب"
            className={getOperatorButtonClass('*')}
          >
            ×
          </button>

          <button type="button" onClick={() => handleDigit('4')} className={digitButtonClass}>
            ۴
          </button>
          <button type="button" onClick={() => handleDigit('5')} className={digitButtonClass}>
            ۵
          </button>
          <button type="button" onClick={() => handleDigit('6')} className={digitButtonClass}>
            ۶
          </button>
          <button
            type="button"
            onClick={() => handleOperator('-')}
            aria-label="تفریق"
            className={getOperatorButtonClass('-')}
          >
            −
          </button>

          <button type="button" onClick={() => handleDigit('1')} className={digitButtonClass}>
            ۱
          </button>
          <button type="button" onClick={() => handleDigit('2')} className={digitButtonClass}>
            ۲
          </button>
          <button type="button" onClick={() => handleDigit('3')} className={digitButtonClass}>
            ۳
          </button>
          <button
            type="button"
            onClick={() => handleOperator('+')}
            aria-label="جمع"
            className={getOperatorButtonClass('+')}
          >
            +
          </button>

          <button
            type="button"
            onClick={handleToggleSign}
            aria-label="تغییر علامت"
            className={digitButtonClass}
          >
            ±
          </button>
          <button type="button" onClick={() => handleDigit('0')} className={digitButtonClass}>
            ۰
          </button>
          <button
            type="button"
            onClick={handleDecimal}
            aria-label="ممیز"
            className={digitButtonClass}
          >
            ٫
          </button>
          <button
            type="button"
            onClick={handleEquals}
            aria-label="مساوی"
            className="h-14 sm:h-16 rounded-2xl bg-orange-600 hover:bg-orange-700 active:scale-[0.97] text-white text-2xl font-medium transition-all duration-150 select-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
          >
            =
          </button>
        </div>
      </div>
    </main>
  );
}
