// Answers here are public. Never put account, operator or merchant details in this file.
export const topics={
 commande:{label:'Ma commande',questions:[
  ['Où en est ma commande ?','Ouvrez Mon espace pour voir vos commandes et leur statut. Pour une impression A4, la page d’impression permet aussi de vérifier son état.','/client.html','Ouvrir Mon espace'],
  ['Le vendeur n’a pas encore répondu','Si le paiement est confirmé, la commande peut encore être en attente de l’imprimerie. Consultez le suivi, puis contactez l’assistance si le statut ne bouge pas.','/client.html','Voir mes commandes'],
  ['Modifier une commande','Si votre commande est déjà enregistrée, contactez l’assistance avant de passer une autre commande. Si vous voyez un lien Messages dans la commande, vous pouvez aussi écrire à l’imprimerie.','/client.html','Voir ma commande']
 ]},
 paiement:{label:'Paiement',questions:[
  ['Le portail ne s’ouvre pas','Retournez à la commande enregistrée et essayez de rouvrir le même paiement. Utilisez « Vérifier le statut » si la page ne vous redirige pas. Vous n’avez pas à renvoyer votre fichier.','/impression-a4.html','Retrouver mon impression'],
  ['Le paiement a échoué','Après un échec confirmé, utilisez « Réessayer » sur la même commande et choisissez l’un des moyens proposés. Si vous constatez un débit, vérifiez le statut et signalez-le avant de repayer.','/impression-a4.html','Voir le suivi'],
  ['Mon compte a été débité','Vérifiez le statut de la commande. Si elle reste à payer, contactez l’assistance sans refaire le paiement. Ne transmettez jamais votre code PIN ou votre code reçu par SMS.','/client.html','Vérifier ma commande'],
  ['Je ne reçois pas le code SMS','Vérifiez votre numéro sur la page officielle de votre portefeuille. N’envoyez jamais le code de sécurité dans ce chat, même à un agent.','/client.html','Revenir à Mon espace'],
  ['Quels moyens de paiement sont proposés ?','Seuls les moyens affichés sur votre commande sont disponibles pour votre achat. Saisissez vos codes uniquement sur la page officielle du portefeuille.','/impression-a4.html','Ouvrir le parcours A4']
 ]},
 impression:{label:'Impression et fichier',questions:[
  ['Quel fichier envoyer pour une copie A4 ?','Le formulaire A4 accepte une image JPG, PNG ou WebP de 5 Mo maximum. Le PDF n’est pas accepté dans ce formulaire. Vérifiez l’aperçu avant de continuer.','/impression-a4.html','Ouvrir l’impression A4'],
  ['Mon fichier ne s’envoie pas','Vérifiez le format, la taille et la connexion. Si une commande existe déjà, ouvrez son suivi au lieu de recommencer.','/impression-a4.html','Voir le formulaire A4'],
  ['Puis-je donner des consignes ?','Utilisez le champ d’instructions du formulaire si l’offre le propose. Pour l’A4, vous pouvez par exemple indiquer « en noir et blanc ».','/impression-a4.html','Voir le formulaire'],
  ['Je cherche une autre impression','Consultez la boutique pour voir les offres disponibles. Si vous ne trouvez pas le service, expliquez votre besoin à l’assistance.','/index.html#collections','Voir la boutique']
 ]},
 retrait:{label:'Retrait en boutique',questions:[
  ['Où récupérer ma commande ?','Attendez que la commande soit indiquée comme prête. Le suivi vous donne le lieu de retrait lorsqu’il est disponible. Un paiement confirmé ne signifie pas que l’impression est prête.','/client.html','Voir le retrait de ma commande'],
  ['Comment confirmer le retrait ?','Une fois en boutique, suivez les indications de la commande. Ne partagez pas le code de retrait à distance et ne confirmez la réception qu’après avoir récupéré votre article.','/client.html','Voir les instructions'],
  ['Le scan ou le retrait bloque','Gardez le statut et le code privés. Si le vendeur ou vous ne pouvez pas terminer la confirmation, envoyez un message à l’assistance.','/client.html','Ouvrir le suivi']
 ]},
 remboursement:{label:'Annulation et remboursement',questions:[
  ['Je veux annuler','Contactez l’assistance pour vérifier si la commande peut encore être annulée. L’assistant ne peut pas l’annuler et ne fait aucun transfert.','/client.html','Voir ma commande'],
  ['Je veux demander un remboursement','Contactez l’assistance pour que l’équipe vérifie la commande et le paiement. Ne partagez ni PIN, ni OTP, ni numéro de carte. Cet assistant ne peut pas reverser des fonds.','/client.html','Vérifier ma commande'],
  ['Mon remboursement est-il terminé ?','Cet assistant ne voit pas les mouvements de votre portefeuille. L’équipe peut vérifier votre demande ; ouvrez Mes demandes pour retrouver sa réponse.',null,null]
 ]},
 compte:{label:'Connexion et compte',questions:[
  ['J’ai oublié mon mot de passe','Sur la page de connexion, choisissez « Mot de passe oublié ou à définir ? ». Ne partagez pas votre mot de passe ou votre lien de réinitialisation.','/connexion.html','Aller à la connexion'],
  ['Je ne vois pas mes commandes','Vérifiez que vous utilisez le même compte que lors de la commande. L’assistant ne peut pas révéler les informations d’un autre compte.','/client.html','Voir Mon espace'],
  ['Comment sont traitées mes données ?','La notice de confidentialité explique les informations utilisées sur AnbaLakay. Les choix de ce menu n’envoient pas votre texte : seul « Envoyer » transmet un message d’assistance.','/legal.html#confidentialite','Lire la notice']
 ]},
 partenaire:{label:'Devenir partenaire',questions:[
  ['Comment proposer mes services ?','Ouvrez la page Devenir partenaire et suivez les indications pour présenter votre activité. L’assistant ne promet pas d’acceptation.','/devenir-partenaire.html','Voir la page partenaire'],
  ['Comment décrire ma zone d’impression ?','Précisez le support, la surface imprimable, les dimensions et les fichiers acceptés dans les champs prévus. L’offre reste soumise à validation.','/devenir-partenaire.html','Voir les informations partenaire']
 ]},
 autre:{label:'Autre question',questions:[]}
};
export function topicLabel(key){return Object.hasOwn(topics,key)?topics[key].label:topics.autre.label}
export function looksSensitive(body){
 return /(?:otp|pin|mot de passe|code de (?:sécurité|verification|vérification)|password)\s*(?:est\s*|:|=)?\s*[a-z0-9]*\d[a-z0-9]{3,}/iu.test(body)
  || /(^|[^\d])(?:\d[ -]?){13,19}([^\d]|$)/u.test(body);
}
