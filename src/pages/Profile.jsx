import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import apiClient from "../services/apiClient";
import PageWithSidebar from "../components/shared/Sidebar/PageWithSidebar.jsx";
// Mes absences et Jours de travail aux couleurs du CRM, avec la fenêtre d'« Heures et absences » (dev 11/12/2026).
import MyAbsences from "../components/absences/MyAbsences.jsx";
import WorkingDays from "../components/profile/WorkingDays.jsx";
import { Tag } from "./TrackingSheetFinance/components/PageKit.jsx";
import "../components/profile/profile.css";

const ROLE_LABELS = {
  admin: "Admin", ceo: "CEO", sales: "Sales", setter: "Setter", hr: "RH",
  head_of_sales: "Head of Sales", head_of_sales_manager: "Manager Sales",
  finance_director: "Dir. Finance", finance_team: "Finance", finance: "Finance",
  acquisition_director: "Dir. Acquisition", head_of_acquisition: "Head of Acquisition",
  tech: "Tech", marketing: "Marketing", customer_success_manager: "CSM",
};


export default function Profile() {
  const navigate = useNavigate();
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("darkMode") === "true");
  const [session, setSession] = useState(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [pwLoading, setPwLoading] = useState(false);

  // Jours de travail enregistrés : Mes absences se relit (décompte des jours) après un changement.
  const [daysRevision, setDaysRevision] = useState(0);

  // Partage des nouveaux leads PAR-SETTER : liste des setters rattachés + flag immédiat
  const [setters, setSetters] = useState([]);
  const [savingSetterId, setSavingSetterId] = useState(null);
  const [savingManualId, setSavingManualId] = useState(null);
  const [savingRepondeurId, setSavingRepondeurId] = useState(null);
  const [shareError, setShareError] = useState("");
  const [shareSuccess, setShareSuccess] = useState("");

  // P4 : Force setter R1 → mon agenda (per-sales toggle)
  const [forceR1, setForceR1] = useState(false);
  const [forceR1Loading, setForceR1Loading] = useState(false);
  const [forceR1Error, setForceR1Error] = useState("");
  const [forceR1Success, setForceR1Success] = useState("");

  useEffect(() => {
    localStorage.setItem("darkMode", darkMode);
  }, [darkMode]);

  useEffect(() => {
    const init = async () => {
      try {
        const data = await apiClient.getMe();
        setSession(data?.user ?? data);
      } catch {
        navigate("/login");
        return;
      }

      // Load setters rattachés + leur flag immédiat (partage par-setter)
      try {
        const r = await apiClient.get('/api/v1/users/me/setters');
        setSetters(Array.isArray(r) ? r : []);
      } catch {
        // Backend not ready yet — keep empty
      }

      // P4 : Load force_setter_r1_to_calendar toggle
      try {
        const r = await apiClient.get('/api/v1/users/me/force-setter-r1');
        setForceR1(!!r?.force_setter_r1_to_calendar);
      } catch {
        // Backend not ready yet — keep false
      }
    };
    init();
  }, [navigate]);

  const toggleForceR1 = async () => {
    const newVal = !forceR1;
    setForceR1Loading(true);
    setForceR1Error("");
    setForceR1Success("");
    setForceR1(newVal);
    try {
      await apiClient.put('/api/v1/users/me/force-setter-r1', { force_setter_r1_to_calendar: newVal });
      setForceR1Success(newVal ? "Activé." : "Désactivé.");
      setTimeout(() => setForceR1Success(""), 2500);
    } catch (e) {
      setForceR1(!newVal);
      setForceR1Error(e?.message || "Erreur lors de la mise à jour.");
    } finally {
      setForceR1Loading(false);
    }
  };

  // Mode "Répondeur uniquement" (2026-07-17) : ce setter ne reçoit ni les
  // nouveaux leads ni l'overflow 24h — seuls les leads passés en Répondeur
  // lui basculent (comme nouveaux leads). Exclusif avec "immédiat" (le
  // backend éteint l'autre flag, on fait pareil en optimistic).
  const toggleSetterRepondeur = async (setterId, currentVal) => {
    const newVal = !currentVal;
    setSavingRepondeurId(setterId);
    setShareError("");
    setShareSuccess("");
    setSetters((prev) => prev.map((s) => (s.setter_id === setterId
      ? { ...s, repondeur_only: newVal, immediate_new_leads: newVal ? false : s.immediate_new_leads }
      : s)));
    try {
      await apiClient.put(`/api/v1/users/me/setters/${setterId}/repondeur-only`, { value: newVal });
      setShareSuccess(newVal ? "Répondeurs uniquement activé." : "Mode répondeurs désactivé.");
      setTimeout(() => setShareSuccess(""), 2500);
    } catch (e) {
      setSetters((prev) => prev.map((s) => (s.setter_id === setterId ? { ...s, repondeur_only: currentVal } : s)));
      setShareError(e?.message || "Erreur lors de la mise à jour.");
    } finally {
      setSavingRepondeurId(null);
    }
  };

  const toggleSetterImmediate = async (setterId, currentVal) => {
    const newVal = !currentVal;
    setSavingSetterId(setterId);
    setShareError("");
    setShareSuccess("");
    // Optimistic update for snappy UX
    setSetters((prev) => prev.map((s) => (s.setter_id === setterId
      ? { ...s, immediate_new_leads: newVal, repondeur_only: newVal ? false : s.repondeur_only }
      : s)));
    try {
      await apiClient.put(`/api/v1/users/me/setters/${setterId}/immediate`, { value: newVal });
      setShareSuccess(newVal ? "Immédiat activé." : "Repassé en 24h.");
      setTimeout(() => setShareSuccess(""), 2500);
    } catch (e) {
      // Rollback optimistic update
      setSetters((prev) => prev.map((s) => (s.setter_id === setterId ? { ...s, immediate_new_leads: currentVal } : s)));
      setShareError(e?.message || "Erreur lors de la mise à jour.");
    } finally {
      setSavingSetterId(null);
    }
  };

  // Mode MANUEL : ce setter ne reçoit aucun lead auto, le sales lui donne les leads.
  const toggleSetterManual = async (setterId, currentVal) => {
    const newVal = !currentVal;
    setSavingManualId(setterId);
    setShareError("");
    setShareSuccess("");
    setSetters((prev) => prev.map((s) => (s.setter_id === setterId ? { ...s, manual_only: newVal } : s)));
    try {
      await apiClient.put(`/api/v1/users/me/setters/${setterId}/manual`, { value: newVal });
      setShareSuccess(newVal ? "Mode manuel activé." : "Mode auto rétabli.");
      setTimeout(() => setShareSuccess(""), 2500);
    } catch (e) {
      setSetters((prev) => prev.map((s) => (s.setter_id === setterId ? { ...s, manual_only: currentVal } : s)));
      setShareError(e?.message || "Erreur lors de la mise à jour.");
    } finally {
      setSavingManualId(null);
    }
  };

  // Couleurs du CRM (jetons --o-* de styles/tokens.css, clair et sombre) : plus de bleu indigo (dev 11/12/2026).
  const C = {
    bg: "var(--o-card)",
    border: "var(--o-line)",
    surface: "var(--o-page)",
    text: "var(--o-ink)",
    muted: "var(--o-muted)",
    secondary: "var(--o-ink-2)",
    accent: darkMode ? "#ededed" : "#2b2927",
    onAccent: darkMode ? "#141414" : "#ffffff",
    subtle: "var(--o-fill)",
    shadow: "0 1px 2px rgba(50, 40, 30, .03), 0 10px 30px -22px rgba(50, 40, 30, .16)",
  };

  const inputStyle = {
    width: "100%",
    padding: "12px 14px",
    borderRadius: "10px",
    border: `1px solid ${C.border}`,
    background: C.subtle,
    color: C.text,
    fontSize: "14px",
    fontFamily: "Inter, sans-serif",
    outline: "none",
    transition: "border-color 0.2s",
    boxSizing: "border-box",
  };

  const cardStyle = {
    background: C.bg,
    border: `1px solid ${C.border}`,
    borderRadius: "22px",
    padding: "22px 24px 24px",
    boxShadow: C.shadow,
  };

  const errBox = {
    padding: "10px 14px", borderRadius: "10px",
    background: darkMode ? "rgba(239,68,68,0.12)" : "#fef2f2",
    color: "#ef4444", fontSize: "13px", marginBottom: "16px",
    border: `1px solid ${darkMode ? "rgba(239,68,68,0.25)" : "#fecaca"}`,
  };
  const okBox = {
    padding: "10px 14px", borderRadius: "10px",
    background: darkMode ? "rgba(34,197,94,0.12)" : "#f0fdf4",
    color: "#22c55e", fontSize: "13px", marginBottom: "16px",
    border: `1px solid ${darkMode ? "rgba(34,197,94,0.25)" : "#bbf7d0"}`,
  };

  // ── Password handlers ──
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwError("");
    setPwSuccess("");
    if (newPassword.length < 8) {
      setPwError("Le nouveau mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("Les mots de passe ne correspondent pas.");
      return;
    }
    setPwLoading(true);
    try {
      await apiClient.changePassword(currentPassword, newPassword);
      setPwSuccess("Mot de passe modifié avec succès.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwError(err.message || "Erreur lors du changement de mot de passe.");
    } finally {
      setPwLoading(false);
    }
  };

  const isCloser = ['sales', 'head_of_sales', 'head_of_sales_manager', 'admin'].includes(session?.role);
  const roleLabel = (session?.job_title || "").trim() || ROLE_LABELS[session?.role] || session?.role || "";
  const displayName = session?.name || session?.full_name || (session?.email || "").split("@")[0];

  // ── Cartes (réutilisées dans la grille 2 colonnes) ──
  const absencesCard = session?.id ? <MyAbsences key={daysRevision} /> : null;
  const workingDaysCard = <WorkingDays onSaved={() => setDaysRevision((r) => r + 1)} />;

  const passwordCard = (
    <div style={cardStyle}>
      <h2 style={{ fontSize: "16px", fontWeight: 500, letterSpacing: "-0.012em", margin: "0 0 6px", color: C.text }}>
        Mot de passe
      </h2>
      <p style={{ fontSize: "13px", color: C.muted, margin: "0 0 24px" }}>
        Modifiez votre mot de passe de connexion.
      </p>

      {pwError && <div style={errBox}>{pwError}</div>}
      {pwSuccess && <div style={okBox}>{pwSuccess}</div>}

      <form onSubmit={handlePasswordSubmit} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <div>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 500, color: C.secondary, marginBottom: "6px" }}>
            Mot de passe actuel
          </label>
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)}
            required maxLength={128} style={inputStyle}
            onFocus={(e) => (e.target.style.borderColor = C.accent)}
            onBlur={(e) => (e.target.style.borderColor = C.border)} />
        </div>
        <div>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 500, color: C.secondary, marginBottom: "6px" }}>
            Nouveau mot de passe
          </label>
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
            required minLength={8} maxLength={128} style={inputStyle}
            onFocus={(e) => (e.target.style.borderColor = C.accent)}
            onBlur={(e) => (e.target.style.borderColor = C.border)} />
          <span style={{ fontSize: "11px", color: C.muted, marginTop: "4px", display: "block" }}>Minimum 8 caractères</span>
        </div>
        <div>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 500, color: C.secondary, marginBottom: "6px" }}>
            Confirmer le nouveau mot de passe
          </label>
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
            required minLength={8} maxLength={128} style={inputStyle}
            onFocus={(e) => (e.target.style.borderColor = C.accent)}
            onBlur={(e) => (e.target.style.borderColor = C.border)} />
        </div>
        <button type="submit" disabled={pwLoading} style={{
          marginTop: "8px", padding: "13px 0", borderRadius: "12px", border: "none",
          background: pwLoading ? C.muted : C.accent, color: C.onAccent, fontSize: "14px",
          fontWeight: 500, fontFamily: "Inter, sans-serif",
          cursor: pwLoading ? "not-allowed" : "pointer", transition: "background 0.2s, transform 0.1s",
        }}
          onMouseEnter={(e) => { if (!pwLoading) e.currentTarget.style.filter = "brightness(1.1)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.filter = "none"; }}
        >
          {pwLoading ? "Modification..." : "Modifier le mot de passe"}
        </button>
      </form>
    </div>
  );

  const prefsCard = (
    <div style={cardStyle}>
      <h2 style={{ fontSize: "16px", fontWeight: 500, letterSpacing: "-0.012em", margin: "0 0 6px", color: C.text }}>
        Partage avec setter
      </h2>
      <p style={{ fontSize: "13px", color: C.muted, margin: "0 0 20px", lineHeight: 1.5 }}>
        Cochez les setters qui voient vos nouveaux leads en <strong style={{ color: C.text }}>immédiat</strong>.
        Les autres setters rattachés les reçoivent quand même, mais après <strong style={{ color: C.text }}>24h</strong>.
      </p>

      {shareError && <div style={errBox}>{shareError}</div>}
      {shareSuccess && <div style={okBox}>{shareSuccess}</div>}

      {setters.length === 0 ? (
        <div style={{
          padding: "14px 18px", borderRadius: 14, border: `1px dashed ${C.border}`,
          background: C.subtle, color: C.muted, fontSize: 13,
        }}>
          Aucun setter rattaché pour le moment.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {setters.map((s) => {
            const saving = savingSetterId === s.setter_id;
            const on = !!s.immediate_new_leads;
            const manual = !!s.manual_only;
            const savingManual = savingManualId === s.setter_id;
            const repondeur = !!s.repondeur_only;
            const savingRepondeur = savingRepondeurId === s.setter_id;
            const renderSwitch = (active) => (
              <div style={{
                width: "44px", height: "24px", borderRadius: "999px",
                background: active ? C.accent : "var(--o-track)",
                position: "relative", transition: "background 0.2s", flexShrink: 0,
              }}>
                <div style={{
                  position: "absolute", top: "2px", left: active ? "22px" : "2px",
                  width: "20px", height: "20px", borderRadius: "50%",
                  background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                  transition: "left 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
                }} />
              </div>
            );
            return (
              <div
                key={s.setter_id}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "14px 18px", borderRadius: "14px",
                  border: `1px solid ${C.border}`, background: C.subtle, transition: "all 0.15s",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <span style={{ fontSize: "14px", fontWeight: 500, color: C.text, fontFamily: "Inter, sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {s.full_name || s.email}
                  </span>
                  {s.target_type === "team" && (
                    <span title="Rattachement via équipe : le réglage s'applique à toute l'équipe" style={{ fontSize: 10, fontWeight: 500, color: C.muted, background: darkMode ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)", border: `1px solid ${C.border}`, borderRadius: 999, padding: "1px 7px", flexShrink: 0 }}>équipe</span>
                  )}
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 18, flexShrink: 0 }}>
                  {/* Manuel : ce setter ne reçoit aucun lead auto, le sales lui donne les leads */}
                  <span
                    title="Manuel : ce setter ne reçoit aucun lead automatiquement ; vous lui donnez les leads à traiter depuis votre Tracking Sheet."
                    onClick={() => { if (!savingManual) toggleSetterManual(s.setter_id, manual); }}
                    style={{ display: "flex", alignItems: "center", gap: 7, cursor: savingManual ? "not-allowed" : "pointer", opacity: savingManual ? 0.6 : 1 }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 500, color: manual ? C.accent : C.muted }}>manuel</span>
                    {renderSwitch(manual)}
                  </span>
                  {/* Répondeurs uniquement : seuls les leads passés en Répondeur basculent */}
                  <span
                    title={manual ? "Sans objet en mode manuel" : "Répondeurs uniquement : ce setter ne voit ni vos nouveaux leads ni vos leads après 24h — seuls vos leads passés en Répondeur lui arrivent, comme nouveaux leads."}
                    onClick={() => { if (!savingRepondeur && !manual) toggleSetterRepondeur(s.setter_id, repondeur); }}
                    style={{ display: "flex", alignItems: "center", gap: 7, cursor: (savingRepondeur || manual) ? "not-allowed" : "pointer", opacity: manual ? 0.35 : (savingRepondeur ? 0.6 : 1) }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 500, color: repondeur ? C.accent : C.muted }}>répondeurs</span>
                    {renderSwitch(repondeur)}
                  </span>
                  {/* Immédiat / 24h : sans objet en mode manuel (grisé) */}
                  <span
                    title={manual ? "Sans objet en mode manuel" : "Immédiat : ce setter voit vos nouveaux leads tout de suite (sinon après 24h)"}
                    onClick={() => { if (!saving && !manual) toggleSetterImmediate(s.setter_id, on); }}
                    style={{ display: "flex", alignItems: "center", gap: 7, cursor: (saving || manual) ? "not-allowed" : "pointer", opacity: manual ? 0.35 : (saving ? 0.6 : 1) }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 500, color: on ? C.accent : C.muted }}>{on ? "immédiat" : "24h"}</span>
                    {renderSwitch(on)}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* P4 : toggle force R1 setter -> mon agenda */}
      <p style={{ fontSize: "12px", color: C.muted, margin: "20px 0 8px", lineHeight: 1.5 }}>
        Si activé, tous les R1 placés par votre setter créent automatiquement un événement
        dans votre agenda Google (override le choix du setter). Désactivé par défaut.
      </p>
      {forceR1Error && (
        <div style={{ padding: "8px 12px", borderRadius: 10, background: darkMode ? "rgba(239,68,68,0.12)" : "#fef2f2", color: "#ef4444", fontSize: 12, marginBottom: 12, border: `1px solid ${darkMode ? "rgba(239,68,68,0.25)" : "#fecaca"}` }}>{forceR1Error}</div>
      )}
      {forceR1Success && (
        <div style={{ padding: "8px 12px", borderRadius: 10, background: darkMode ? "rgba(34,197,94,0.12)" : "#f0fdf4", color: "#22c55e", fontSize: 12, marginBottom: 12, border: `1px solid ${darkMode ? "rgba(34,197,94,0.25)" : "#bbf7d0"}` }}>{forceR1Success}</div>
      )}
      <div
        onClick={() => { if (!forceR1Loading) toggleForceR1(); }}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "14px 18px", borderRadius: "14px",
          border: `1px solid ${C.border}`, background: C.subtle,
          cursor: forceR1Loading ? "not-allowed" : "pointer",
          opacity: forceR1Loading ? 0.7 : 1, transition: "all 0.15s",
        }}
        onMouseEnter={(e) => { if (!forceR1Loading) e.currentTarget.style.borderColor = C.accent; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = C.border; }}
      >
        <span style={{ fontSize: 14, fontWeight: 500, color: C.text, fontFamily: "Inter, sans-serif" }}>
          Forcer les R1 setter dans mon agenda
        </span>
        <div style={{
          width: 44, height: 24, borderRadius: 999,
          background: forceR1 ? C.accent : "var(--o-track)",
          position: "relative", transition: "background 0.2s", flexShrink: 0,
        }}>
          <div style={{
            position: "absolute", top: 2,
            left: forceR1 ? 22 : 2,
            width: 20, height: 20, borderRadius: "50%",
            background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
            transition: "left 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
          }} />
        </div>
      </div>
    </div>
  );

  return (
    // Menu de gauche à la place de la navbar (09/11/2026). Couleurs du CRM (11/12/2026) : toile et cartes du kit Finance.
    <PageWithSidebar darkMode={darkMode} setDarkMode={setDarkMode}>
      <div className="fst-root ab-root pf-root">
        <div className="pf-wrap">
          <header className="pf-who">
            {session?.avatar_url
              ? <img src={session.avatar_url} alt="" />
              : <span className="pf-initial" aria-hidden="true">{(displayName || "?").charAt(0).toUpperCase()}</span>}
            <div style={{ minWidth: 0 }}>
              <div className="pf-name">{displayName}</div>
              <div className="pf-mail"><span>{session?.email}</span>{roleLabel && <Tag>{roleLabel}</Tag>}</div>
            </div>
          </header>
          <div className="pf-grid">
            <div className="pf-col">
              {absencesCard}
              {isCloser && prefsCard}
            </div>
            <div className="pf-col">
              {workingDaysCard}
              {passwordCard}
            </div>
          </div>
        </div>
      </div>
    </PageWithSidebar>
  );
}
