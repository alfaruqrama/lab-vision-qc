import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import type { InstrumentType, ControlLevel } from '@/lib/types';
import { toast } from 'sonner';

import { InstrumentSelector } from '@/features/qc/components';
import { StepIndicator } from './StepIndicator';
import { StepLevel } from './StepLevel';
import { StepForm } from './StepForm';
import { HandoverShift } from '@/pages/HandoverShift';

export default function InputQC() {
  const navigate = useNavigate();
  const { canAccess } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [instrument, setInstrument] = useState<InstrumentType | null>(null);
  const [level, setLevel] = useState<ControlLevel | null>(null);
  const [selectedInstrument, setSelectedInstrument] = useState<InstrumentType | null>(null);

  // Access control
  useEffect(() => {
    if (!canAccess('input-qc')) {
      toast.error('Akses ditolak', {
        description: 'Hanya admin dan petugas yang dapat mengakses halaman ini',
      });
      navigate('/qc');
    }
  }, [canAccess, navigate]);

  function handleInstrumentSelect(selected: InstrumentType) {
    setInstrument(selected);
    setSelectedInstrument(selected);
    if (selected === 'CA660' || selected === 'EASYLITE') {
      // Single-level instruments, skip level select
      setLevel('Kontrol');
      setStep(3);
    } else if (selected === 'ONCALL1' || selected === 'ONCALL2') {
      // On-call stores three separate controls
      setLevel(null);
      setStep(2);
    } else {
      setLevel(null);
      setStep(2);
    }
  }

  function handleLevelSelect(selectedLevel: ControlLevel) {
    setLevel(selectedLevel);
    setStep(3);
  }

  function handleBackToInstrument() {
    setStep(1);
    setInstrument(null);
    setLevel(null);
    setSelectedInstrument(null);
  }

  function handleBackToLevel() {
    if (instrument === 'CA660' || instrument === 'EASYLITE' || instrument === 'CLEVER1' || instrument === 'CLEVER2') {
      handleBackToInstrument();
    } else {
      setStep(2);
      setLevel(null);
      setSelectedInstrument(null);
    }
  }

  // Total steps now includes shift handover (step 4)
  const totalSteps = 4;

  return (
    <div className="space-y-5">
      {/* Step indicator */}
      {step > 1 && (
        <StepIndicator currentStep={step} totalSteps={totalSteps} />
      )}

      {/* Step 1: Select instrument */}
      {step === 1 && (
        <div className="space-y-5">
          <div>
            <h1 className="text-xl font-bold">Input QC Harian</h1>
            <p className="text-sm text-muted-foreground">Pilih instrumen</p>
          </div>
          <InstrumentSelector onSelect={handleInstrumentSelect} />
        </div>
      )}

      {/* Step 2: Select level */}
      {step === 2 && instrument && (
        <StepLevel
          instrument={instrument}
          onSelect={handleLevelSelect}
          onBack={handleBackToInstrument}
        />
      )}

      {/* Step 3: Form entry */}
      {step === 3 && instrument && level && (
        <StepForm
          instrument={instrument}
          level={level}
          onBack={handleBackToLevel}
          onShiftHandover={() => setStep(4)}
        />
      )}

      {/* Step 4: Shift handover */}
      {step === 4 && selectedInstrument !== null && level !== null && (
        <HandoverShift instrument={instrument} level={level} />
      )}
    </div>
  );
}
