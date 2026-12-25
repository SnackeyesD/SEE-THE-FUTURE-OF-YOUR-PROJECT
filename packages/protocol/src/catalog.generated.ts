// AUTO-GENERATED FILE — DO NOT EDIT BY HAND.
// Source: packages/engine/engine/events.py (EVENT_CATALOG)
//         packages/engine/engine/models (MODELS)
// Regenerate with: npm run catalog:generate
import type { DistributionSpec, ScenarioEvent } from "./generated";

export type EventType = ScenarioEvent["type"];

export type EventCatalogTarget = {
  id: string;
  label: string;
};

export type EventCatalogEntry = {
  type: EventType;
  label: string;
  description: string;
  target: string;
  targetLabel: string;
  mode: "multiplicative" | "additive";
  allowedTargets: EventCatalogTarget[];
  defaultMagnitude: DistributionSpec;
};

export type ModelInput = {
  key: string;
  label: string;
  /** Unité neutre : `currency`, `currency/unit`, `currency/month` ou un texte. */
  unit: string;
  group: string;
  required: boolean;
  minimum: number;
  maximum: number | null;
  default: number | null;
  /** Option commune à tous les modèles, sans effet tant qu'elle n'est pas saisie. */
  option: boolean;
  /** Au-delà, la valeur reste permise mais `warning` est montré. */
  warnAbove: number | null;
  warning: string | null;
  /** Options à saisir avec celle-ci. */
  needs: string[];
  /** Option principale sans laquelle celle-ci n'a pas de sens. */
  refines: string | null;
};

export type ModelDeclaration = {
  name: string;
  title: string;
  summary: string;
  inputs: ModelInput[];
  eventTargets: string[];
  /** Métriques facultatives produites ; les autres sont « non disponible ». */
  metrics: string[];
  /** Nom de ce qui est vendu, au pluriel. */
  soldLabel: string;
  /** Limite principale, à montrer avant de choisir le modèle. */
  limitation: string;
  /** Réponses du questionnaire auxquelles le modèle convient. */
  fits: Record<string, string[]>;
  benchmarkSector: string | null;
  benchmarkSubsector: string | null;
};

export type FitQuestion = {
  id: string;
  label: string;
  options: Array<{ id: string; label: string }>;
};

export const EVENT_CATALOG: EventCatalogEntry[] = [
  {
    "type": "supplier_price_rise",
    "label": "Hausse du prix fournisseur",
    "description": "Le coût d'achat augmente de 5 à 30 % pendant la fenêtre.",
    "target": "unit_cost",
    "targetLabel": "Coût d'achat unitaire",
    "mode": "multiplicative",
    "allowedTargets": [
      {
        "id": "logistics_cost_per_unit",
        "label": "Coût logistique unitaire"
      },
      {
        "id": "unit_cost",
        "label": "Coût d'achat unitaire"
      }
    ],
    "defaultMagnitude": {
      "kind": "triangular",
      "low": 1.05,
      "mode": 1.15,
      "high": 1.3
    }
  },
  {
    "type": "supply_disruption",
    "label": "Rupture d'approvisionnement",
    "description": "Le délai de livraison s'allonge de 1 à 4 mois (ou les pertes augmentent).",
    "target": "reorder_lead_time_months",
    "targetLabel": "Délai de réapprovisionnement",
    "mode": "additive",
    "allowedTargets": [
      {
        "id": "loss_rate",
        "label": "Taux de perte mensuel"
      },
      {
        "id": "reorder_lead_time_months",
        "label": "Délai de réapprovisionnement"
      }
    ],
    "defaultMagnitude": {
      "kind": "triangular",
      "low": 1.0,
      "mode": 2.0,
      "high": 4.0
    }
  },
  {
    "type": "competitor_entry",
    "label": "Arrivée d'un concurrent",
    "description": "La demande baisse de 5 à 30 % pendant la fenêtre.",
    "target": "demand_mean_monthly",
    "targetLabel": "Demande moyenne mensuelle",
    "mode": "multiplicative",
    "allowedTargets": [
      {
        "id": "demand_mean_monthly",
        "label": "Demande moyenne mensuelle"
      }
    ],
    "defaultMagnitude": {
      "kind": "triangular",
      "low": 0.7,
      "mode": 0.85,
      "high": 0.95
    }
  },
  {
    "type": "power_outage",
    "label": "Coupure d'électricité prolongée",
    "description": "Les pertes de stock augmentent de 1 à 5 points par mois.",
    "target": "loss_rate",
    "targetLabel": "Taux de perte mensuel",
    "mode": "additive",
    "allowedTargets": [
      {
        "id": "fixed_costs_monthly",
        "label": "Coûts fixes mensuels"
      },
      {
        "id": "loss_rate",
        "label": "Taux de perte mensuel"
      }
    ],
    "defaultMagnitude": {
      "kind": "uniform",
      "low": 0.01,
      "high": 0.05
    }
  },
  {
    "type": "fx_shock",
    "label": "Choc de change",
    "description": "La logistique augmente de 3 à 15 % pendant la fenêtre.",
    "target": "logistics_cost_per_unit",
    "targetLabel": "Coût logistique unitaire",
    "mode": "multiplicative",
    "allowedTargets": [
      {
        "id": "logistics_cost_per_unit",
        "label": "Coût logistique unitaire"
      },
      {
        "id": "unit_cost",
        "label": "Coût d'achat unitaire"
      }
    ],
    "defaultMagnitude": {
      "kind": "triangular",
      "low": 1.03,
      "mode": 1.08,
      "high": 1.15
    }
  },
  {
    "type": "demand_peak",
    "label": "Pic de demande",
    "description": "La demande augmente de 10 à 60 % pendant la fenêtre.",
    "target": "demand_mean_monthly",
    "targetLabel": "Demande moyenne mensuelle",
    "mode": "multiplicative",
    "allowedTargets": [
      {
        "id": "demand_mean_monthly",
        "label": "Demande moyenne mensuelle"
      }
    ],
    "defaultMagnitude": {
      "kind": "triangular",
      "low": 1.1,
      "mode": 1.3,
      "high": 1.6
    }
  },
  {
    "type": "key_customer_loss",
    "label": "Perte d'un client majeur",
    "description": "La demande baisse de 10 à 40 % pendant la fenêtre.",
    "target": "demand_mean_monthly",
    "targetLabel": "Demande moyenne mensuelle",
    "mode": "multiplicative",
    "allowedTargets": [
      {
        "id": "demand_mean_monthly",
        "label": "Demande moyenne mensuelle"
      }
    ],
    "defaultMagnitude": {
      "kind": "triangular",
      "low": 0.6,
      "mode": 0.75,
      "high": 0.9
    }
  },
];

export const EVENT_CATALOG_BY_TYPE: Record<EventType, EventCatalogEntry> = {
  "supplier_price_rise": EVENT_CATALOG[0],
  "supply_disruption": EVENT_CATALOG[1],
  "competitor_entry": EVENT_CATALOG[2],
  "power_outage": EVENT_CATALOG[3],
  "fx_shock": EVENT_CATALOG[4],
  "demand_peak": EVENT_CATALOG[5],
  "key_customer_loss": EVENT_CATALOG[6],
};

/** Groupes d'hypothèses, dans l'ordre d'affichage. */
export const INPUT_GROUPS: Array<{ id: string; label: string }> = [
  {
    "id": "prix",
    "label": "Prix"
  },
  {
    "id": "couts",
    "label": "Coûts"
  },
  {
    "id": "demande",
    "label": "Demande"
  },
  {
    "id": "capacite",
    "label": "Capacité"
  },
  {
    "id": "stock",
    "label": "Stock"
  },
  {
    "id": "finance",
    "label": "Finance"
  }
];

/** Questionnaire pour choisir un modèle sans IA. */
export const FIT_QUESTIONS: FitQuestion[] = [
  {
    "id": "sells",
    "label": "Que vendez-vous ?",
    "options": [
      {
        "id": "goods",
        "label": "Des produits achetés puis revendus"
      },
      {
        "id": "service",
        "label": "Du temps, un savoir-faire ou des prestations"
      },
      {
        "id": "made",
        "label": "Des produits que je fabrique ou cuisine"
      },
      {
        "id": "other",
        "label": "Autre chose"
      }
    ]
  },
  {
    "id": "limit",
    "label": "Qu'est-ce qui limite vos ventes ?",
    "options": [
      {
        "id": "stock",
        "label": "Le stock disponible"
      },
      {
        "id": "capacity",
        "label": "Les personnes, les machines ou les horaires"
      },
      {
        "id": "demand",
        "label": "Seulement le nombre de clients"
      }
    ]
  },
  {
    "id": "billing",
    "label": "Comment vos clients paient-ils ?",
    "options": [
      {
        "id": "purchase",
        "label": "À chaque achat ou prestation"
      },
      {
        "id": "subscription",
        "label": "Par abonnement"
      }
    ]
  }
];

export const MODEL_CATALOG: ModelDeclaration[] = [
  {
    "name": "retail_depot",
    "title": "Dépôt de revente",
    "summary": "Achat puis revente d'un produit moyen, mois par mois : un prix, un coût d'achat, une demande, un stock avec pertes et réapprovisionnement, des coûts fixes. Les ventes d'un mois sont limitées au stock disponible ce mois-là : un stock cible inférieur à 1 mois bride les ventes, et sans stock initial le début se passe sans vente.",
    "inputs": [
      {
        "key": "initial_cash",
        "label": "Trésorerie initiale",
        "unit": "currency",
        "group": "finance",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_price",
        "label": "Prix de vente unitaire",
        "unit": "currency/unit",
        "group": "prix",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_cost",
        "label": "Coût d'achat unitaire",
        "unit": "currency/unit",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "fixed_costs_monthly",
        "label": "Coûts fixes mensuels",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_mean_monthly",
        "label": "Demande moyenne mensuelle",
        "unit": "unités/mois",
        "group": "demande",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_cv",
        "label": "Coefficient de variation de la demande",
        "unit": "sans unité",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 5.0,
        "default": 0.2,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "loss_rate",
        "label": "Taux de perte mensuel du stock",
        "unit": "fraction",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.02,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "logistics_cost_per_unit",
        "label": "Coût logistique unitaire",
        "unit": "currency/unit",
        "group": "couts",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "target_stock_months",
        "label": "Stock cible",
        "unit": "mois de demande",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "reorder_lead_time_months",
        "label": "Délai de réapprovisionnement",
        "unit": "mois",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "initial_stock",
        "label": "Stock initial",
        "unit": "unités",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "tax_rate",
        "label": "Taux d'imposition sur le bénéfice",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment",
        "label": "Investissement de départ",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment_life_months",
        "label": "Durée d'amortissement de l'investissement",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 60.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_start_share",
        "label": "Part de la demande atteinte le premier mois",
        "unit": "fraction",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_months",
        "label": "Mois où la demande atteint 100 %",
        "unit": "mois",
        "group": "demande",
        "required": false,
        "minimum": 1.0,
        "maximum": 120.0,
        "default": 6.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "loan_amount",
        "label": "Montant emprunté",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "loan_annual_rate",
          "loan_months"
        ],
        "refines": null
      },
      {
        "key": "loan_annual_rate",
        "label": "Taux d'intérêt annuel de l'emprunt",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "loan_months",
        "label": "Durée de remboursement de l'emprunt",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 36.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "late_payment_share",
        "label": "Part des ventes payées en retard",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "late_payment_delay_months"
        ],
        "refines": null
      },
      {
        "key": "late_payment_delay_months",
        "label": "Retard de paiement des clients",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "late_payment_share"
      },
      {
        "key": "unpaid_share",
        "label": "Part des ventes jamais payées",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "supplier_delay_months",
        "label": "Délai de paiement accordé par les fournisseurs",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      }
    ],
    "eventTargets": [
      "unit_cost",
      "logistics_cost_per_unit",
      "fixed_costs_monthly",
      "demand_mean_monthly",
      "loss_rate",
      "reorder_lead_time_months"
    ],
    "metrics": [
      "units_lost",
      "stockout_months",
      "end_stock",
      "inventory_value",
      "loan_balance",
      "receivables",
      "payables"
    ],
    "soldLabel": "unités",
    "limitation": "Un seul produit moyen ; ne compte ni la fabrication, ni la capacité de travail, ni les abonnements.",
    "fits": {
      "sells": [
        "goods"
      ],
      "limit": [
        "stock",
        "demand"
      ],
      "billing": [
        "purchase"
      ]
    },
    "benchmarkSector": "retail",
    "benchmarkSubsector": "alimentation_generale"
  },
  {
    "name": "service",
    "title": "Service",
    "summary": "Vente de prestations, mois par mois : un prix moyen, une demande, des salaires par poste et des coûts fixes, sans stock. Les ventes d'un mois sont limitées à la capacité : postes × prestations par poste et par jour × jours ouvrés × taux d'occupation maximal, car un planning n'est jamais plein (trajets, absences, creux). La demande au-delà est refusée, pas reportée au mois suivant.",
    "inputs": [
      {
        "key": "initial_cash",
        "label": "Trésorerie initiale",
        "unit": "currency",
        "group": "finance",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_price",
        "label": "Prix moyen d'une prestation",
        "unit": "currency/unit",
        "group": "prix",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_cost",
        "label": "Coût variable par prestation",
        "unit": "currency/unit",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "wage_per_post_monthly",
        "label": "Salaire mensuel par poste, charges comprises",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "fixed_costs_monthly",
        "label": "Autres coûts fixes mensuels, hors salaires",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_mean_monthly",
        "label": "Demande moyenne mensuelle",
        "unit": "prestations/mois",
        "group": "demande",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_cv",
        "label": "Coefficient de variation de la demande",
        "unit": "sans unité",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 5.0,
        "default": 0.2,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "staff_count",
        "label": "Postes de travail (personnes ou machines)",
        "unit": "postes",
        "group": "capacite",
        "required": true,
        "minimum": 0.01,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "services_per_day",
        "label": "Prestations par poste et par jour",
        "unit": "prestations/jour",
        "group": "capacite",
        "required": true,
        "minimum": 0.001,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "working_days_monthly",
        "label": "Jours ouvrés par mois",
        "unit": "jours/mois",
        "group": "capacite",
        "required": true,
        "minimum": 1.0,
        "maximum": 31.0,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "max_occupancy",
        "label": "Taux d'occupation maximal réaliste",
        "unit": "fraction",
        "group": "capacite",
        "required": true,
        "minimum": 0.01,
        "maximum": 1.0,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "tax_rate",
        "label": "Taux d'imposition sur le bénéfice",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment",
        "label": "Investissement de départ",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment_life_months",
        "label": "Durée d'amortissement de l'investissement",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 60.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_start_share",
        "label": "Part de la demande atteinte le premier mois",
        "unit": "fraction",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_months",
        "label": "Mois où la demande atteint 100 %",
        "unit": "mois",
        "group": "demande",
        "required": false,
        "minimum": 1.0,
        "maximum": 120.0,
        "default": 6.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "loan_amount",
        "label": "Montant emprunté",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "loan_annual_rate",
          "loan_months"
        ],
        "refines": null
      },
      {
        "key": "loan_annual_rate",
        "label": "Taux d'intérêt annuel de l'emprunt",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "loan_months",
        "label": "Durée de remboursement de l'emprunt",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 36.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "late_payment_share",
        "label": "Part des ventes payées en retard",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "late_payment_delay_months"
        ],
        "refines": null
      },
      {
        "key": "late_payment_delay_months",
        "label": "Retard de paiement des clients",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "late_payment_share"
      },
      {
        "key": "unpaid_share",
        "label": "Part des ventes jamais payées",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "supplier_delay_months",
        "label": "Délai de paiement accordé par les fournisseurs",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      }
    ],
    "eventTargets": [
      "unit_cost",
      "fixed_costs_monthly",
      "demand_mean_monthly"
    ],
    "metrics": [
      "unmet_demand",
      "occupancy",
      "capacity",
      "loan_balance",
      "receivables",
      "payables"
    ],
    "soldLabel": "prestations",
    "limitation": "Une seule prestation moyenne ; ne compte ni le stock, ni les abonnements, et la demande refusée est perdue.",
    "fits": {
      "sells": [
        "service"
      ],
      "limit": [
        "capacity",
        "demand"
      ],
      "billing": [
        "purchase"
      ]
    },
    "benchmarkSector": null,
    "benchmarkSubsector": null
  },
  {
    "name": "subscription",
    "title": "Abonnement",
    "summary": "Clients qui paient chaque mois, comme un logiciel en ligne, une salle de sport ou une newsletter payante. Clients d'un mois = clients du mois précédent moins les départs, plus les nouveaux. Un nouveau client coûte une acquisition, puis paie dès son premier mois. Au-delà du nombre maximal de clients, s'il est précisé, les nouveaux sont refusés.",
    "inputs": [
      {
        "key": "initial_cash",
        "label": "Trésorerie initiale",
        "unit": "currency",
        "group": "finance",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_price",
        "label": "Prix mensuel de l'abonnement",
        "unit": "currency/month",
        "group": "prix",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_cost",
        "label": "Coût mensuel par client actif",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "acquisition_cost",
        "label": "Coût d'acquisition par nouveau client",
        "unit": "currency/unit",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "fixed_costs_monthly",
        "label": "Coûts fixes mensuels",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_mean_monthly",
        "label": "Nouveaux clients par mois",
        "unit": "clients/mois",
        "group": "demande",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "churn_rate_monthly",
        "label": "Part des clients qui partent chaque mois",
        "unit": "fraction par mois",
        "group": "demande",
        "required": true,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": null,
        "option": false,
        "warnAbove": 0.15,
        "warning": "Vérifiez que ce taux est mensuel : à 15 % par mois, environ 86 % des clients sont partis au bout d'un an.",
        "needs": [],
        "refines": null
      },
      {
        "key": "initial_clients",
        "label": "Clients déjà abonnés au départ",
        "unit": "clients",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_cv",
        "label": "Coefficient de variation des nouveaux clients",
        "unit": "sans unité",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 5.0,
        "default": 0.2,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "max_clients",
        "label": "Nombre maximal de clients actifs (0 : sans limite)",
        "unit": "clients",
        "group": "capacite",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "tax_rate",
        "label": "Taux d'imposition sur le bénéfice",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment",
        "label": "Investissement de départ",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment_life_months",
        "label": "Durée d'amortissement de l'investissement",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 60.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_start_share",
        "label": "Part de la demande atteinte le premier mois",
        "unit": "fraction",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_months",
        "label": "Mois où la demande atteint 100 %",
        "unit": "mois",
        "group": "demande",
        "required": false,
        "minimum": 1.0,
        "maximum": 120.0,
        "default": 6.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "loan_amount",
        "label": "Montant emprunté",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "loan_annual_rate",
          "loan_months"
        ],
        "refines": null
      },
      {
        "key": "loan_annual_rate",
        "label": "Taux d'intérêt annuel de l'emprunt",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "loan_months",
        "label": "Durée de remboursement de l'emprunt",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 36.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "late_payment_share",
        "label": "Part des ventes payées en retard",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "late_payment_delay_months"
        ],
        "refines": null
      },
      {
        "key": "late_payment_delay_months",
        "label": "Retard de paiement des clients",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "late_payment_share"
      },
      {
        "key": "unpaid_share",
        "label": "Part des ventes jamais payées",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "supplier_delay_months",
        "label": "Délai de paiement accordé par les fournisseurs",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      }
    ],
    "eventTargets": [
      "unit_cost",
      "fixed_costs_monthly",
      "demand_mean_monthly"
    ],
    "metrics": [
      "clients",
      "recurring_revenue",
      "acquisition_costs",
      "unmet_demand",
      "loan_balance",
      "receivables",
      "payables"
    ],
    "soldLabel": "clients actifs",
    "limitation": "Une seule formule, payée au mois ; le taux de départ est le même pour les anciens et les nouveaux clients, et les paiements annuels d'avance ne sont pas comptés.",
    "fits": {
      "sells": [
        "goods",
        "service",
        "made",
        "other"
      ],
      "limit": [
        "capacity",
        "demand"
      ],
      "billing": [
        "subscription"
      ]
    },
    "benchmarkSector": null,
    "benchmarkSubsector": null
  },
  {
    "name": "production",
    "title": "Production et restauration",
    "summary": "Fabrication ou cuisine puis vente dans le mois : un prix, un coût des matières, des salaires par poste et des coûts fixes. Ventes d'un mois = la plus petite valeur entre la demande, la capacité (postes × unités par poste et par jour × jours ouvrés) et les matières disponibles, pertes déduites. Les unités perdues coûtent leurs matières. La demande au-delà est refusée, pas reportée au mois suivant.",
    "inputs": [
      {
        "key": "initial_cash",
        "label": "Trésorerie initiale",
        "unit": "currency",
        "group": "finance",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_price",
        "label": "Prix de vente unitaire",
        "unit": "currency/unit",
        "group": "prix",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "unit_cost",
        "label": "Coût des matières par unité fabriquée",
        "unit": "currency/unit",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "wage_per_post_monthly",
        "label": "Salaire mensuel par poste, charges comprises",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "fixed_costs_monthly",
        "label": "Autres coûts fixes mensuels, hors salaires",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_mean_monthly",
        "label": "Demande moyenne mensuelle",
        "unit": "unités/mois",
        "group": "demande",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "demand_cv",
        "label": "Coefficient de variation de la demande",
        "unit": "sans unité",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 5.0,
        "default": 0.2,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "staff_count",
        "label": "Postes de travail (personnes ou machines)",
        "unit": "postes",
        "group": "capacite",
        "required": true,
        "minimum": 0.01,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "units_per_day",
        "label": "Unités fabriquées par poste et par jour",
        "unit": "unités/jour",
        "group": "capacite",
        "required": true,
        "minimum": 0.001,
        "maximum": null,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "working_days_monthly",
        "label": "Jours ouvrés par mois",
        "unit": "jours/mois",
        "group": "capacite",
        "required": true,
        "minimum": 1.0,
        "maximum": 31.0,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "loss_rate",
        "label": "Part de la fabrication perdue ou invendue",
        "unit": "fraction",
        "group": "capacite",
        "required": true,
        "minimum": 0.0,
        "maximum": 0.95,
        "default": null,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "materials_max_monthly",
        "label": "Unités fabricables avec les matières disponibles par mois (0 = sans limite)",
        "unit": "unités/mois",
        "group": "capacite",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "tax_rate",
        "label": "Taux d'imposition sur le bénéfice",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": false,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment",
        "label": "Investissement de départ",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "investment_life_months",
        "label": "Durée d'amortissement de l'investissement",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 60.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_start_share",
        "label": "Part de la demande atteinte le premier mois",
        "unit": "fraction",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "ramp_months",
        "label": "Mois où la demande atteint 100 %",
        "unit": "mois",
        "group": "demande",
        "required": false,
        "minimum": 1.0,
        "maximum": 120.0,
        "default": 6.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "loan_amount",
        "label": "Montant emprunté",
        "unit": "currency",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "loan_annual_rate",
          "loan_months"
        ],
        "refines": null
      },
      {
        "key": "loan_annual_rate",
        "label": "Taux d'intérêt annuel de l'emprunt",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "loan_months",
        "label": "Durée de remboursement de l'emprunt",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 1.0,
        "maximum": 600.0,
        "default": 36.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "loan_amount"
      },
      {
        "key": "late_payment_share",
        "label": "Part des ventes payées en retard",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [
          "late_payment_delay_months"
        ],
        "refines": null
      },
      {
        "key": "late_payment_delay_months",
        "label": "Retard de paiement des clients",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": "late_payment_share"
      },
      {
        "key": "unpaid_share",
        "label": "Part des ventes jamais payées",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      },
      {
        "key": "supplier_delay_months",
        "label": "Délai de paiement accordé par les fournisseurs",
        "unit": "mois",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 0.0,
        "option": true,
        "warnAbove": null,
        "warning": null,
        "needs": [],
        "refines": null
      }
    ],
    "eventTargets": [
      "unit_cost",
      "fixed_costs_monthly",
      "demand_mean_monthly",
      "loss_rate"
    ],
    "metrics": [
      "unmet_demand",
      "occupancy",
      "capacity",
      "units_lost",
      "loan_balance",
      "receivables",
      "payables"
    ],
    "soldLabel": "unités",
    "limitation": "Un seul produit moyen, vendu le mois de sa fabrication ; ne compte ni les recettes détaillées, ni le stock de produits finis.",
    "fits": {
      "sells": [
        "made"
      ],
      "limit": [
        "stock",
        "capacity",
        "demand"
      ],
      "billing": [
        "purchase"
      ]
    },
    "benchmarkSector": null,
    "benchmarkSubsector": null
  }
];
