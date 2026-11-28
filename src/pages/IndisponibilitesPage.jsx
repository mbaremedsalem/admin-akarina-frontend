import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  CalendarDays,
  CalendarOff,
  ImageOff,
  MapPin,
  Video,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { api } from "../api/client";
import { useResource } from "../api/useResource";
import AvailabilityCalendar from "../components/AvailabilityCalendar";
import Modal from "../components/Modal";
import ResourceForm from "../components/ResourceForm";

function typeBienLabel(t, type) {
  return {
    ceremonie: t("biens.typeCeremonie"),
    duplexe: t("biens.typeDuplexe"),
    appartement: t("biens.typeAppartement"),
    terrain: t("biens.typeTerrain"),
    commercial: t("biens.typeCommercial"),
  }[type] ?? type;
}

function typeTransactionLabel(t, type) {
  return { vente: t("bienForm.typeVente"), location: t("bienForm.typeLocation") }[type] ?? type;
}

function uniteLabel(t, unite) {
  return {
    forfait: t("bienForm.uniteForfait"),
    jour: t("bienForm.uniteJour"),
    "3jours": t("bienForm.unite3Jours"),
    mois: t("bienForm.uniteMois"),
  }[unite] ?? unite;
}

function statutLabel(t, statut) {
  return {
    disponible: t("bienForm.statutDisponible"),
    attribue: t("bienForm.statutAttribue"),
    pas_encore_disponible: t("bienForm.statutPasEncoreDisponible"),
  }[statut] ?? statut;
}

export default function IndisponibilitesPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [bien, setBien] = useState(null);
  const [selectError, setSelectError] = useState(null);
  const [selecting, setSelecting] = useState(null); // reference en cours de chargement
  const [modal, setModal] = useState(null);

  // Biens en location a la journee (jour, 3 jours, forfait) : les seuls qui
  // ont un calendrier jour par jour. Les locations au mois utilisent un
  // statut manuel et les ventes n'ont pas de reservation.
  const { items: biensLocation, loading: listLoading, error: listError } = useResource("/biens/", {
    type_transaction: "location",
  });
  // La liste /biens/ ne renvoie que la photo principale : on charge toutes
  // les videos en un appel pour afficher celle de chaque bien sur sa carte.
  const { items: videos } = useResource("/medias/", { type_media: "video" });
  const videoParBien = useMemo(() => {
    const map = new Map();
    [...videos]
      .sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0))
      .forEach((m) => {
        if (m.fichier && !map.has(m.bien)) map.set(m.bien, m.fichier);
      });
    return map;
  }, [videos]);

  const biensCalendrier = useMemo(
    () => biensLocation.filter((b) => b.unite_prix !== "mois"),
    [biensLocation]
  );

  // Recherche locale par reference, titre, adresse, quartier ou ville.
  const filteredBiens = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return biensCalendrier;
    return biensCalendrier.filter((b) =>
      [b.reference, b.titre, b.titre_ar, b.adresse_complete, b.quartier?.nom, b.ville?.nom]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [biensCalendrier, search]);

  async function selectBien(reference) {
    setSelecting(reference);
    setSelectError(null);
    try {
      const data = await api.get(`/biens/${encodeURIComponent(reference)}/`);
      setBien(data);
    } catch (err) {
      setSelectError(err.message);
    } finally {
      setSelecting(null);
    }
  }

  function reset() {
    setBien(null);
    setSelectError(null);
  }

  async function reloadBien() {
    const data = await api.get(`/biens/${bien.reference}/`);
    setBien(data);
  }

  async function handleCreate(values) {
    await api.post("/indisponibilites/", { ...values, bien: bien.id });
    setModal(null);
    reloadBien();
  }

  async function handleEdit(row, values) {
    await api.patch(`/indisponibilites/${row.id}/`, values);
    setModal(null);
    reloadBien();
  }

  async function handleDelete(row) {
    if (!window.confirm(t("common.confirmDelete"))) return;
    try {
      await api.del(`/indisponibilites/${row.id}/`);
      reloadBien();
    } catch (err) {
      window.alert(err.message);
    }
  }

  const periodFields = [
    { key: "date_debut", label: t("indisponibilites.fieldStart"), type: "date", required: true },
    { key: "date_fin", label: t("indisponibilites.fieldEnd"), type: "date", required: true },
    {
      key: "motif",
      label: t("indisponibilites.fieldReason"),
      icon: MessageSquare,
      placeholder: t("indisponibilites.fieldReasonPlaceholder"),
    },
  ];

  return (
    <div className="resource-page">
      <div className="page-header">
        <h1>
          <span className="page-header-icon">
            <CalendarOff className="icon" strokeWidth={2} />
          </span>
          {t("indisponibilites.title")}
        </h1>
      </div>

      {!bien && (
        <>
          <div className="bien-search-form">
            <div className="field-icon-wrap">
              <Search className="icon" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("indisponibilites.searchPlaceholder")}
              />
            </div>
          </div>

          <p className="muted">{t("indisponibilites.listHint")}</p>

          {(listError || selectError) && (
            <div className="alert alert-error">
              <AlertCircle className="icon-sm" />
              <span>{listError || selectError}</span>
            </div>
          )}

          {listLoading ? (
            <div className="empty-state">{t("common.loading")}</div>
          ) : filteredBiens.length === 0 ? (
            <div className="empty-state">
              <CalendarOff className="icon" />
              {t("indisponibilites.noBiens")}
            </div>
          ) : (
            <div className="cal-bien-grid">
              {filteredBiens.map((b) => {
                const adresse = [b.adresse_complete, b.quartier?.nom, b.ville?.nom].filter(Boolean).join(", ");
                const video = videoParBien.get(b.id);
                return (
                  <button
                    type="button"
                    key={b.reference}
                    className="cal-bien-card"
                    disabled={selecting !== null}
                    onClick={() => selectBien(b.reference)}
                  >
                    <div
                      className="cal-bien-card-media"
                      onMouseEnter={(e) => e.currentTarget.querySelector("video")?.play().catch(() => {})}
                      onMouseLeave={(e) => e.currentTarget.querySelector("video")?.pause()}
                    >
                      {video ? (
                        <video
                          src={video}
                          poster={b.photo_principale || undefined}
                          muted
                          loop
                          playsInline
                          preload="metadata"
                        />
                      ) : b.photo_principale ? (
                        <img src={b.photo_principale} alt="" loading="lazy" />
                      ) : (
                        <div className="cal-bien-card-noimg">
                          <ImageOff className="icon" />
                        </div>
                      )}
                      <span className="cal-bien-card-type">{typeBienLabel(t, b.type_bien)}</span>
                      {video && (
                        <span className="cal-bien-card-video">
                          <Video className="icon-sm" />
                          {t("medias.typeVideo")}
                        </span>
                      )}
                      {b.statut_disponibilite && (
                        <span className={"cal-bien-card-statut cal-statut-" + b.statut_disponibilite}>
                          {statutLabel(t, b.statut_disponibilite)}
                        </span>
                      )}
                    </div>
                    <div className="cal-bien-card-body">
                      <div className="cal-bien-card-title">{b.titre}</div>
                      <div className="cal-bien-card-ref">{b.reference}</div>
                      <div className="cal-bien-card-line">
                        <MapPin className="icon-sm" />
                        <span>{adresse || "-"}</span>
                      </div>
                      {b.prix != null && (
                        <div className="cal-bien-card-prix">
                          {Number(b.prix).toLocaleString()} MRU
                          {b.unite_prix && <span className="muted"> / {uniteLabel(t, b.unite_prix)}</span>}
                        </div>
                      )}
                      <div className="cal-bien-card-cta">
                        <CalendarDays className="icon-sm" />
                        {selecting === b.reference ? t("common.loading") : t("indisponibilites.openCalendar")}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {bien && (
        <>
          <div className="bien-summary-card">
            <div>
              <div className="bien-summary-title">{bien.titre}</div>
              <span className="muted" style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>
                {bien.reference}
              </span>{" "}
              <span className="muted">
                &middot; {typeBienLabel(t, bien.type_bien)} &middot; {typeTransactionLabel(t, bien.type_transaction)}
              </span>
            </div>
            <button type="button" className="btn btn-small" onClick={reset}>
              <RotateCcw className="icon-sm" />
              {t("indisponibilites.changeButton")}
            </button>
          </div>

          {bien.unite_prix === "mois" ? (
            <div className="empty-state">
              <CalendarOff className="icon" />
              {t("indisponibilites.notApplicableMois")}
            </div>
          ) : (
            <div className="calendar-manager-layout">
              <div className="detail-card">
                <h3 style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  <CalendarOff className="icon-sm" />
                  {t("indisponibilites.calendarTitle")}
                </h3>
                <AvailabilityCalendar indisponibilites={bien.indisponibilites || []} />
              </div>

              <div>
                <div className="page-header" style={{ marginBottom: "0.75rem" }}>
                  <h3 style={{ margin: 0 }}>{t("indisponibilites.periodsTitle")}</h3>
                  <button type="button" className="btn btn-primary btn-small" onClick={() => setModal({ mode: "create" })}>
                    <Plus className="icon-sm" />
                    {t("indisponibilites.addPeriod")}
                  </button>
                </div>

                {(bien.indisponibilites || []).length === 0 ? (
                  <div className="empty-state">
                    <CalendarOff className="icon" />
                    {t("indisponibilites.noPeriods")}
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{t("indisponibilites.colStart")}</th>
                          <th>{t("indisponibilites.colEnd")}</th>
                          <th>{t("indisponibilites.colReason")}</th>
                          <th className="actions-col">{t("common.actions")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bien.indisponibilites.map((row) => (
                          <tr key={row.id}>
                            <td>{row.date_debut}</td>
                            <td>{row.date_fin}</td>
                            <td>{row.motif || "-"}</td>
                            <td className="actions-col">
                              <div className="row-actions">
                                <button
                                  className="btn btn-small"
                                  type="button"
                                  onClick={() => setModal({ mode: "edit", row })}
                                >
                                  <Pencil className="icon-sm" />
                                  {t("common.edit")}
                                </button>
                                <button
                                  className="btn btn-small btn-danger"
                                  type="button"
                                  onClick={() => handleDelete(row)}
                                >
                                  <Trash2 className="icon-sm" />
                                  {t("common.delete")}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {modal && (
        <Modal
          title={modal.mode === "create" ? t("indisponibilites.addPeriod") : t("indisponibilites.editPeriod")}
          onClose={() => setModal(null)}
          width="420px"
        >
          <ResourceForm
            fields={periodFields}
            initialValues={modal.mode === "edit" ? modal.row : undefined}
            onSubmit={(values) => (modal.mode === "create" ? handleCreate(values) : handleEdit(modal.row, values))}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}
    </div>
  );
}
