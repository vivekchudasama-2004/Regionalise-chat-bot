'use client';

import { Upload, FileText, Scan, Lock } from 'lucide-react';

interface Props {
    inputType: 'file' | 'text';
    onInputTypeChange: (v: 'file' | 'text') => void;
    file: File | null;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    textInput: string;
    onTextChange: (v: string) => void;
    onAnalyze: () => void;
    t: (key: any, params?: any) => string;
}

/** Drag & drop + text input + analyze CTA. Pure presentational. */
export default function ReportUploadDropzone({
    inputType, onInputTypeChange, file, onFileChange, textInput, onTextChange, onAnalyze, t,
}: Props) {
    return (
        <>
            <div className="rep-toggle" role="tablist" aria-label="Input type">
                <button
                    type="button"
                    onClick={() => onInputTypeChange('file')}
                    aria-pressed={inputType === 'file'}
                    className={inputType === 'file' ? 'rep-toggle__btn rep-toggle__btn--active' : 'rep-toggle__btn'}
                >
                    {t('reports.upload.toggle.file')}
                </button>
                <button
                    type="button"
                    onClick={() => onInputTypeChange('text')}
                    aria-pressed={inputType === 'text'}
                    className={inputType === 'text' ? 'rep-toggle__btn rep-toggle__btn--active' : 'rep-toggle__btn'}
                >
                    {t('reports.upload.toggle.text')}
                </button>
            </div>

            {inputType === 'file' ? (
                <>
                    <label htmlFor="file-upload" className="rep-drop">
                        <span className="rep-drop__orb" aria-hidden="true">
                            <Upload className="w-8 h-8" />
                        </span>
                        <p className="rep-drop__main">{t('reports.upload.dropzone.main')}</p>
                        <p className="rep-drop__sub">{t('reports.upload.dropzone.sub')}</p>
                        <input id="file-upload" type="file" className="hidden" onChange={onFileChange} accept=".pdf,.png,.jpg,.jpeg,.txt,.csv" />
                    </label>
                    {file && (
                        <p className="rep-filepill">
                            <FileText className="w-4 h-4" aria-hidden="true" />
                            {file.name}
                        </p>
                    )}
                </>
            ) : (
                <textarea
                    value={textInput}
                    onChange={(e) => onTextChange(e.target.value)}
                    placeholder={t('reports.upload.text_placeholder')}
                    className="rep-area"
                    aria-label={t('reports.upload.text_placeholder')}
                />
            )}

            <div>
                <button
                    onClick={onAnalyze}
                    disabled={inputType === 'file' ? !file : !textInput.trim()}
                    className="rep-cta"
                >
                    <Scan className="w-4 h-4" aria-hidden="true" />
                    {t('reports.upload.analyze_button')}
                </button>
                <p className="rep-secure">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    {t('reports.upload.security')}
                </p>
            </div>
        </>
    );
}

