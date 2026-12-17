# Pilote isolé AnbaLakay — Freda Pay
Ajout à la branche de recette uniquement. Le code, le webhook et la configuration Tranzak ne changent pas. Ce pilote ne lit ni n'écrit dans le registre des commandes et ne peut pas marquer une vraie commande payée.

## Préparer la recette
Sur un Vercel Preview protégé pour cette seule branche, configurer :
- ANBA_FREDA_SANDBOX=1
- ANBA_FREDA_TEST_KEY : clé Issuing de test, obtenue sous Clés API (jamais de clé live)
- ANBA_FREDA_SANDBOX_OWNER : UUID d'un compte confirmé de la base AnbaLakay Sandbox
- ANBA_FREDA_SUPABASE_ANON : clé publique de cette même base (pas de service role)
- ANBA_FREDA_TEST_RUN : identifiant facultatif alphanumérique minuscule de 4 à 10 caractères, pour un nouvel essai voulu, jamais pour réessayer après un timeout.

En étant connecté au compte de recette, ouvrir Impression A4 → Essayer Freda Pay. Choisir MonCash ou NatCash, ouvrir la page hébergée par le prestataire, puis revenir au premier onglet pour vérifier. Le prestataire documente une URL de retour pour la carte seulement ; ne pas en déduire une redirection automatique pour les portefeuilles. Un essai de 25 G par réseau est réutilisé tant que la référence ne change pas.

Le module Freda expose la création et la lecture du retrait pour les contrôles côté serveur, mais aucun bouton ou endpoint ne déclenche de retrait. Une demande en attente n'est pas une réception. Pour un retrait **réel**, garder le tableau de bord du prestataire et confirmer d'abord le réseau, le minimum, le montant net et le bénéficiaire ; vérifier ensuite l'arrivée de l'argent sur le portefeuille, et pas seulement le statut du tableau de bord.

## Avant un pilote réel sur une nouvelle commande
Ne pas réutiliser les 25 G déjà encaissées par Tranzak. Tester d'abord le checkout hébergé du prestataire avec la clé sandbox réelle. Préparer ensuite une nouvelle commande privée, réserver un seul prestataire par commande (et ne jamais basculer pendant une tentative ouverte), conserver l'identifiant du paiement et rapprocher montant, devise, frais et net avant d'écrire « payé ». Les webhooks exigent un secret dédié et doivent être vérifiés et traités côté serveur. Pas de changement global ni de retrait automatique dans cette recette.

Vérification locale : node --test tests/freda-pay.test.cjs. Les échanges avec le prestataire y sont simulés.
