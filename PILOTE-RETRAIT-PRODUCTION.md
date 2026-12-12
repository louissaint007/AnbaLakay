# Retrait AnbaLakay : mise en service indépendante
Cette version ajoute une adresse de retrait et une progression dédiée dans Gestion. Elle réutilise le mode retrait du devis déjà en production. Elle n’active ni paiement, ni Google, ni fournisseur de livraison.
- Appliquer la migration additive `supabase-retrait-production.sql` ; aucun changement de données, fonction de livraison ou paiement.
- Vérifier la disponibilité de la nouvelle colonne et des RPC, puis déployer les fichiers client et Gestion de cette version.
- En cas de problème, redéployer le précédent commit. Les anciennes pages et RPC continuent de fonctionner sur le schéma enrichi ; conserver la colonne évite toute perte d’adresses.
- Test local : `node tests/pickup-production-db.cjs` (PGlite) et `node tests/pickup-production-browser.cjs` (Playwright, Chromium). Aucun test n’envoie de données au site public.
