export type ElementKey = 'photo' | 'name' | 'studentNumber' | 'dateOfBirth' | 'department' | 'qr' | 'issuedAt' | 'expiresAt';

export interface CardStudent {
  id: string;
  name: string;
  studentNumber: string;
  displayStudentNumber: string;
  dateOfBirth: string;
  department: string;
  year: string;
  hasPhoto: boolean;
  photoUrl: string;
  qrValue: string;
  issues: string[];
}

/** Positions are fractions of the original template; fontSize is at referenceWidth. */
export interface LayoutElement {
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: 'Arial' | 'DM Sans' | 'Poppins';
  fontWeight: 400 | 600 | 700;
  color: string;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
  fit: 'contain' | 'cover';
  visible: boolean;
  fontStyle: 'normal' | 'italic';
}

export interface CardLayout { version: 1; elements: Record<ElementKey, LayoutElement> }
export interface CardSettings { issuedAt: string; expiresAt: string; dpi: 300 | 600; widthMm: number }
export interface RenderedCard { canvas: HTMLCanvasElement; widthMm: number; heightMm: number; dpi: 300 | 600 }
export interface BatchFailure { id: string; name: string; reason: string }
export interface BatchProgress { completed: number; total: number; name: string; succeeded: number; failed: number }
