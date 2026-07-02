import React, { useState } from 'react';
import { Sesiune } from '../types';
import { Plus, Archive, Calendar, ShieldAlert, Layers, Edit2, Check, X, Trash2 } from 'lucide-react';

interface SesiuniProps {
  sesiuni: Sesiune[];
  activeSesiune: Sesiune | null;
  onCreateSesiune: (nume: string, dataInceput?: string, dataSfarsit?: string, dataInceputInscrieri?: string, dataSfarsitInscrieri?: string) => Promise<void>;
  onChangeSesiune: (id: string) => Promise<void>;
  onArchiveSesiune: (id: string) => Promise<void>;
  onUpdateSesiuneDates: (id: string, dataInceput?: string, dataSfarsit?: string, dataInceputInscrieri?: string, dataSfarsitInscrieri?: string) => Promise<void>;
  onDeleteSesiune: (id: string) => Promise<void>;
}

export default function Sesiuni({
  sesiuni,
  activeSesiune,
  onCreateSesiune,
  onChangeSesiune,
  onArchiveSesiune,
  onUpdateSesiuneDates,
  onDeleteSesiune
}: SesiuniProps) {
  const [numeNou, setNumeNou] = useState('');
  const [dataInceput, setDataInceput] = useState('');
  const [dataSfarsit, setDataSfarsit] = useState('');
  const [dataInceputInscrieri, setDataInceputInscrieri] = useState('');
  const [dataSfarsitInscrieri, setDataSfarsitInscrieri] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // States for editing dates
  const [editingSesId, setEditingSesId] = useState<string | null>(null);
  const [editDataInceput, setEditDataInceput] = useState('');
  const [editDataSfarsit, setEditDataSfarsit] = useState('');
  const [editDataInceputInscrieri, setEditDataInceputInscrieri] = useState('');
  const [editDataSfarsitInscrieri, setEditDataSfarsitInscrieri] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!numeNou.trim()) return;
    setLoading(true);
    try {
      await onCreateSesiune(
        numeNou.trim(),
        dataInceput || undefined,
        dataSfarsit || undefined,
        dataInceputInscrieri || undefined,
        dataSfarsitInscrieri || undefined
      );
      setNumeNou('');
      setDataInceput('');
      setDataSfarsit('');
      setDataInceputInscrieri('');
      setDataSfarsitInscrieri('');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const startEditing = (ses: Sesiune) => {
    setEditingSesId(ses.id);
    setEditDataInceput(ses.dataInceput || '');
    setEditDataSfarsit(ses.dataSfarsit || '');
    setEditDataInceputInscrieri(ses.dataInceputInscrieri || '');
    setEditDataSfarsitInscrieri(ses.dataSfarsitInscrieri || '');
  };

  const handleSaveDates = async (id: string) => {
    try {
      await onUpdateSesiuneDates(
        id,
        editDataInceput || undefined,
        editDataSfarsit || undefined,
        editDataInceputInscrieri || undefined,
        editDataSfarsitInscrieri || undefined
      );
      setEditingSesId(null);
    } catch (err) {
      console.error('Failed to update session dates:', err);
    }
  };

  // Safe timezone calculation for checking status relative to today
  const getLocalDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const todayStr = getLocalDateString();

  return (
    <div id="sesiuni-container" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-xl font-medium text-slate-200 flex items-center gap-2">
            <Layers className="h-5 w-5 text-blue-500" />
            Sesiuni Multiple de Examen
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Administrează sesiunile de examen, definește intervale de valabilitate procedurale sau arhivează sesiunile finalizate.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Session Card */}
        <div id="creare-sesiune-card" className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 h-fit space-y-4">
          <h3 className="text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-400" />
            Creează Sesiune Nouă
          </h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="session-name-input" className="block text-xs text-slate-400 mb-2">
                Nume Sesiune Examen *
              </label>
              <input
                id="session-name-input"
                type="text"
                placeholder="Ex: Evaluare Națională Iulie 2026"
                value={numeNou}
                onChange={(e) => setNumeNou(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500/50 transition-colors"
                maxLength={40}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="session-start-date" className="block text-xs text-slate-400 mb-2">
                  Dată Început Sesiune
                </label>
                <input
                  id="session-start-date"
                  type="date"
                  value={dataInceput}
                  onChange={(e) => setDataInceput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
              <div>
                <label htmlFor="session-end-date" className="block text-xs text-slate-400 mb-2">
                  Dată Sfârșit Sesiune
                </label>
                <input
                  id="session-end-date"
                  type="date"
                  value={dataSfarsit}
                  onChange={(e) => setDataSfarsit(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-950/30 p-3 rounded-lg border border-slate-800/60">
              <div>
                <label htmlFor="session-enroll-start-date" className="block text-[10px] font-medium text-blue-400 mb-1.5 uppercase tracking-wide">
                  Start Înscrieri
                </label>
                <input
                  id="session-enroll-start-date"
                  type="date"
                  value={dataInceputInscrieri}
                  onChange={(e) => setDataInceputInscrieri(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
              <div>
                <label htmlFor="session-enroll-end-date" className="block text-[10px] font-medium text-blue-400 mb-1.5 uppercase tracking-wide">
                  Sfârșit Înscrieri
                </label>
                <input
                  id="session-enroll-end-date"
                  type="date"
                  value={dataSfarsitInscrieri}
                  onChange={(e) => setDataSfarsitInscrieri(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500/50 transition-colors"
                />
              </div>
            </div>

            <div className="p-3 bg-blue-950/20 border border-blue-900/30 rounded-lg text-xs text-slate-400">
              <span className="font-semibold text-blue-400 block mb-1">Informație de procedură:</span>
              La expirarea termenului de înscrieri, formularul de înregistrare se va dezactiva automat.
            </div>

            <button
              id="submit-session-btn"
              type="submit"
              disabled={loading || !numeNou.trim()}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white disabled:bg-slate-800 disabled:text-slate-500 text-xs font-medium py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Creează și Activează
            </button>
          </form>
        </div>

        {/* Sessions List Card */}
        <div id="lista-sesiuni-card" className="lg:col-span-2 space-y-4">
          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-medium text-slate-300 mb-4 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-400" />
              Sesiuni Înregistrate și Perioade de Valabilitate
            </h3>

            <div className="space-y-4">
              {sesiuni.map((ses) => {
                const isActive = activeSesiune?.id === ses.id;
                const isArchived = ses.status === 'arhivata';
                const isCurrentlyEditing = editingSesId === ses.id;

                // Determine date status
                let dateBadge = null;
                if (ses.dataInceput || ses.dataSfarsit) {
                  const hasStarted = !ses.dataInceput || todayStr >= ses.dataInceput;
                  const hasEnded = ses.dataSfarsit && todayStr > ses.dataSfarsit;

                  if (hasEnded) {
                    dateBadge = (
                      <span className="bg-rose-950/40 text-rose-400 text-[10px] font-medium px-2 py-0.5 rounded border border-rose-900/30">
                        Expirată (Termen depășit)
                      </span>
                    );
                  } else if (!hasStarted) {
                    dateBadge = (
                      <span className="bg-amber-950/40 text-amber-400 text-[10px] font-medium px-2 py-0.5 rounded border border-amber-900/30">
                        Programată (În așteptare)
                      </span>
                    );
                  } else {
                    dateBadge = (
                      <span className="bg-emerald-950/40 text-emerald-400 text-[10px] font-medium px-2 py-0.5 rounded border border-emerald-900/30">
                        În curs de valabilitate
                      </span>
                    );
                  }
                }

                return (
                  <div
                    key={ses.id}
                    id={`sesiune-item-${ses.id}`}
                    className={`p-4 rounded-xl border transition-all duration-200 ${
                      isActive
                        ? 'bg-blue-950/10 border-blue-500/35 shadow-md shadow-blue-500/5'
                        : 'bg-slate-950/50 border-slate-800/80 hover:border-slate-700/80'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-sm font-semibold text-slate-200">
                            {ses.nume}
                          </span>
                          {isActive && (
                            <span className="bg-blue-950 text-blue-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-blue-900/50 flex items-center gap-1">
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse"></span>
                              ACTIVĂ CURENT
                            </span>
                          )}
                          {isArchived && (
                            <span className="bg-slate-900 text-slate-400 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-slate-800">
                              ARHIVATĂ (INACTIVĂ)
                            </span>
                          )}
                          {dateBadge}
                        </div>

                        {/* Validity & Registration dates info */}
                        <div className="text-xs text-slate-400 space-y-1.5 bg-slate-950/40 p-3 rounded-lg border border-slate-900">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <Calendar className="h-3.5 w-3.5 text-blue-400" />
                              <strong>Valabilitate Sesiune:</strong>{' '}
                              {ses.dataInceput || ses.dataSfarsit ? (
                                <>
                                  {ses.dataInceput ? `de la ${new Date(ses.dataInceput).toLocaleDateString('ro-RO')}` : 'fără limită start'}
                                  {' - '}
                                  {ses.dataSfarsit ? `până la ${new Date(ses.dataSfarsit).toLocaleDateString('ro-RO')}` : 'fără limită sfârșit'}
                                </>
                              ) : (
                                <span className="text-slate-500 italic">Perioadă nelimitată (Permanent)</span>
                              )}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1.5 border-t border-slate-900/40">
                            <span className="flex items-center gap-1.5 text-slate-300">
                              <Plus className="h-3.5 w-3.5 text-indigo-400" />
                              <strong>Perioadă Înscrieri:</strong>{' '}
                              {ses.dataInceputInscrieri || ses.dataSfarsitInscrieri ? (
                                <>
                                  {ses.dataInceputInscrieri ? `de la ${new Date(ses.dataInceputInscrieri).toLocaleDateString('ro-RO')}` : 'oricând'}
                                  {' - '}
                                  {ses.dataSfarsitInscrieri ? `până la ${new Date(ses.dataSfarsitInscrieri).toLocaleDateString('ro-RO')}` : 'fără limită'}
                                </>
                              ) : (
                                <span className="text-slate-500 italic">Nu este definită (Oricând)</span>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                          <span>Creat la: {new Date(ses.dataCreare).toLocaleString('ro-RO')}</span>
                          <span>•</span>
                          <span>ID: {ses.id}</span>
                        </div>

                        {/* Inline Dates Form */}
                        {isCurrentlyEditing && (
                          <div className="mt-4 p-3.5 bg-slate-900/90 border border-slate-800 rounded-xl space-y-3">
                            <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-blue-400" />
                              Editează Perioadele Sesiunii
                            </h4>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[10px] text-slate-400 mb-1">Dată Început Sesiune</label>
                                <input
                                  type="date"
                                  value={editDataInceput}
                                  onChange={(e) => setEditDataInceput(e.target.value)}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-400 mb-1">Dată Sfârșit Sesiune</label>
                                <input
                                  type="date"
                                  value={editDataSfarsit}
                                  onChange={(e) => setEditDataSfarsit(e.target.value)}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/60">
                              <div>
                                <label className="block text-[10px] text-blue-400 mb-1 font-semibold uppercase tracking-wide">Start Înscrieri</label>
                                <input
                                  type="date"
                                  value={editDataInceputInscrieri}
                                  onChange={(e) => setEditDataInceputInscrieri(e.target.value)}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-blue-400 mb-1 font-semibold uppercase tracking-wide">Sfârșit Înscrieri</label>
                                <input
                                  type="date"
                                  value={editDataSfarsitInscrieri}
                                  onChange={(e) => setEditDataSfarsitInscrieri(e.target.value)}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingSesId(null)}
                                className="px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200 transition-colors flex items-center gap-1"
                              >
                                <X className="h-3 w-3" /> Anulează
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveDates(ses.id)}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Check className="h-3 w-3" /> Salvează
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 self-end md:self-start">
                        {!isCurrentlyEditing && (
                          <button
                            id={`edit-dates-btn-${ses.id}`}
                            onClick={() => startEditing(ses)}
                            className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg p-1.5 text-xs font-medium transition-all"
                            title="Setează/Editează perioada de valabilitate"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {!isActive && (
                          <button
                            id={`active-btn-${ses.id}`}
                            onClick={() => onChangeSesiune(ses.id)}
                            className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                          >
                            Comută
                          </button>
                        )}

                        {!isArchived && (
                          <>
                            {confirmArchiveId === ses.id ? (
                              <div className="flex items-center gap-1 bg-amber-950/30 border border-amber-900/50 p-1 rounded-lg">
                                <span className="text-[10px] text-amber-400 font-medium px-1 flex items-center gap-0.5">
                                  <ShieldAlert className="h-3 w-3" /> Sigur?
                                </span>
                                <button
                                  id={`confirm-archive-btn-${ses.id}`}
                                  onClick={async () => {
                                    await onArchiveSesiune(ses.id);
                                    setConfirmArchiveId(null);
                                  }}
                                  className="bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-medium py-1 px-1.5 rounded-md transition-colors"
                                >
                                  Da
                                </button>
                                <button
                                  id={`cancel-archive-btn-${ses.id}`}
                                  onClick={() => setConfirmArchiveId(null)}
                                  className="text-slate-400 hover:text-slate-200 text-[10px] font-medium py-1 px-1.5 rounded-md transition-colors"
                                >
                                  Nu
                                </button>
                              </div>
                            ) : (
                              <button
                                id={`archive-btn-${ses.id}`}
                                onClick={() => setConfirmArchiveId(ses.id)}
                                className="text-slate-400 hover:text-amber-400 hover:bg-amber-950/20 border border-transparent hover:border-amber-900/30 rounded-lg p-1.5 text-xs font-medium transition-all cursor-pointer"
                                title="Arhivează sesiunea"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            )}
                          </>
                        )}

                        {/* Option to delete session */}
                        {confirmDeleteId === ses.id ? (
                          <div className="flex items-center gap-1 bg-rose-950/30 border border-rose-900/50 p-1 rounded-lg">
                            <span className="text-[10px] text-rose-400 font-medium px-1 flex items-center gap-0.5">
                              <ShieldAlert className="h-3 w-3" /> Sigur?
                            </span>
                            <button
                              id={`confirm-delete-btn-${ses.id}`}
                              onClick={async () => {
                                await onDeleteSesiune(ses.id);
                                setConfirmDeleteId(null);
                              }}
                              className="bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-medium py-1 px-1.5 rounded-md transition-colors cursor-pointer"
                            >
                              Da
                            </button>
                            <button
                              id={`cancel-delete-btn-${ses.id}`}
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-400 hover:text-slate-200 text-[10px] font-medium py-1 px-1.5 rounded-md transition-colors cursor-pointer"
                            >
                              Nu
                            </button>
                          </div>
                        ) : (
                          <button
                            id={`delete-btn-${ses.id}`}
                            onClick={() => setConfirmDeleteId(ses.id)}
                            className="text-slate-400 hover:text-rose-500 hover:bg-rose-950/20 border border-transparent hover:border-rose-900/30 rounded-lg p-1.5 text-xs font-medium transition-all cursor-pointer"
                            title="Șterge definitiv sesiunea"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
