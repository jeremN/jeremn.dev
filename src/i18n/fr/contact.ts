import type en from '../en/contact'

const copy: typeof en = {
  title: 'Contacter un développeur freelance fullstack · jeremn.dev',
  description:
    'Contactez Jérémie Néhlil, développeur freelance fullstack JavaScript. SvelteKit, React et Node. Disponible pour une mission freelance.',
  eyebrow: '05 / Parlons-en',
  headlineBefore: 'Vous avez un projet en ',
  headlineEmphasis: 'tête ?',
  lead: 'Parlons de ce que vous construisez et de ce que je peux y apporter.',
  emailLabel: 'E-mail',
  basedInLabel: 'Basé à',
  workingLabel: 'Mode de travail',
  workingValue: 'À distance',
  availabilityLabel: 'DISPONIBILITÉ ACTUELLE',
  availabilityBody: "Disponible pour des produits utiles, des collaborations ciblées et un travail d'ingénierie soigné.",
  form: {
    heading: 'Envoyer un message',
    name: 'Nom',
    email: 'Adresse e-mail',
    company: 'Entreprise',
    optional: '(facultatif)',
    need: 'Votre besoin',
    needPlaceholder: 'Choisir une prestation',
    needs: {
      agentic: 'Ingénierie agentique',
      fullstack: 'Développement fullstack',
      audit: 'Audit technique',
      architecture: 'Conseil en architecture',
      training: 'Formation et ateliers',
      other: 'Autre demande',
    },
    message: 'Message',
    messagePlaceholder: 'Que souhaitez-vous faire ?',
    submit: 'Envoyer mon message',
    sending: 'Envoi en cours…',
    errors: {
      nameRequired: 'Ajoutez votre nom.',
      emailRequired: 'Ajoutez votre adresse e-mail.',
      emailInvalid: 'Ajoutez le signe @, comme dans nom@site.fr.',
      needRequired: 'Choisissez une prestation.',
      messageRequired: 'Écrivez quelques lignes.',
      tooLong: 'Ce texte est trop long.',
      notReady: "Le contrôle anti-spam n'est pas terminé. Attendez quelques secondes, puis renvoyez.",
      challenge: "Le contrôle anti-spam n'a pas abouti. Renvoyez le message, ou utilisez le lien e-mail ci-dessous.",
      send: "Le message n'est pas parti. Réessayez dans un instant, ou utilisez le lien e-mail ci-dessous.",
    },
    sentTitle: 'Merci pour votre message.',
    sentBody: "Votre message a bien été envoyé. Je vous répondrai à l'adresse e-mail indiquée.",
  },
}

export default copy
