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
};

export type ModelDeclaration = {
  name: string;
  title: string;
  summary: string;
  inputs: ModelInput[];
  eventTargets: string[];
  /** Métriques facultatives produites ; les autres sont « non disponible ». */
  metrics: string[];
  benchmarkSector: string | null;
  benchmarkSubsector: string | null;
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
    "id": "stock",
    "label": "Stock"
  },
  {
    "id": "finance",
    "label": "Finance"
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
        "default": null
      },
      {
        "key": "unit_price",
        "label": "Prix de vente unitaire",
        "unit": "currency/unit",
        "group": "prix",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null
      },
      {
        "key": "unit_cost",
        "label": "Coût d'achat unitaire",
        "unit": "currency/unit",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null
      },
      {
        "key": "fixed_costs_monthly",
        "label": "Coûts fixes mensuels",
        "unit": "currency/month",
        "group": "couts",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null
      },
      {
        "key": "demand_mean_monthly",
        "label": "Demande moyenne mensuelle",
        "unit": "unités/mois",
        "group": "demande",
        "required": true,
        "minimum": 0.0,
        "maximum": null,
        "default": null
      },
      {
        "key": "demand_cv",
        "label": "Coefficient de variation de la demande",
        "unit": "sans unité",
        "group": "demande",
        "required": false,
        "minimum": 0.0,
        "maximum": 5.0,
        "default": 0.2
      },
      {
        "key": "loss_rate",
        "label": "Taux de perte mensuel du stock",
        "unit": "fraction",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.02
      },
      {
        "key": "logistics_cost_per_unit",
        "label": "Coût logistique unitaire",
        "unit": "currency/unit",
        "group": "couts",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0
      },
      {
        "key": "target_stock_months",
        "label": "Stock cible",
        "unit": "mois de demande",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0
      },
      {
        "key": "reorder_lead_time_months",
        "label": "Délai de réapprovisionnement",
        "unit": "mois",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": 24.0,
        "default": 1.0
      },
      {
        "key": "initial_stock",
        "label": "Stock initial",
        "unit": "unités",
        "group": "stock",
        "required": false,
        "minimum": 0.0,
        "maximum": null,
        "default": 0.0
      },
      {
        "key": "tax_rate",
        "label": "Taux d'imposition sur le bénéfice",
        "unit": "fraction",
        "group": "finance",
        "required": false,
        "minimum": 0.0,
        "maximum": 1.0,
        "default": 0.0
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
      "inventory_value"
    ],
    "benchmarkSector": "retail",
    "benchmarkSubsector": "alimentation_generale"
  }
];
