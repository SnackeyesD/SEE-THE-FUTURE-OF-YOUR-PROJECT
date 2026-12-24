# Projet d'exemple — atelier de biscuits à Berlin

> **Statut** : modèle pédagogique prêt à importer. **Aucune valeur n'est sourcée** :
> toutes sont des estimations de cadrage, marquées avec une confiance de 30 %.

## 1. À quoi sert ce modèle

Il montre le modèle de calcul `production` (matières, capacité, pertes) avec un
emprunt et des clients qui paient en retard.

1. importer le projet depuis l'écran **Projets** ;
2. lancer un calcul final avec la graine `42` ;
3. comparer le profit et la trésorerie, puis lire le capital restant dû et les
   ventes pas encore encaissées ;
4. comparer la branche « Paiement à la livraison ».

## 2. Contenu du fichier

| Bloc | Rôle |
|---|---|
| `brief` | brief validé |
| `scenario` | scénario `production`, devise **EUR**, horizon **24 mois** |
| `branches` | une variante « Paiement à la livraison » |
| `seed` | graine de démonstration `42` |

## 3. Remplacer les estimations

Commencez par la demande, la part des ventes payées en retard et le coût des
matières : ce sont les valeurs qui changent le plus la trésorerie.
