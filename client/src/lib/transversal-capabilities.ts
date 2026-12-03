// YP-68 : capacités transversales du PER — bibliothèque officielle des textes modèles.
// Textes fournis en annexe, utilisés tels quels (aucune reformulation).
// Pour chaque capacité, 20 textes classés du niveau 1 (maîtrise pleinement)
// au niveau 20 (ne maîtrise pas du tout).

export interface TransversalCapabilityDef {
  key: string;
  label: string;
}

export const TRANSVERSAL_CAPABILITIES: TransversalCapabilityDef[] = [
  { key: 'communication', label: 'Communication' },
  { key: 'collaboration', label: 'Collaboration' },
  // YP-76 : « critical_thinking » (Pensée critique) disparaît de l'interface.
  // La colonne reste en base (données préservées) mais n'est plus jamais affichée.
  { key: 'creative_thinking', label: 'Pensée créatrice' },
  { key: 'reflective_approach', label: 'Démarche réflexive' },
  { key: 'learning_strategies', label: 'Stratégies d\'apprentissage' },
];

export interface CapabilityPredefinedText {
  level: number;
  text: string;
}

export const CAPABILITY_PREDEFINED_TEXTS: Record<string, CapabilityPredefinedText[]> = {
  communication: [
    { level: 1, text: 'L\'élève communique avec une aisance remarquable, à l\'oral comme à l\'écrit. Son message est toujours clair, structuré et parfaitement adapté à la situation et à l\'interlocuteur. Il écoute avec attention, reformule pour s\'assurer d\'avoir compris et enrichit les échanges de la classe.' },
    { level: 2, text: 'L\'élève s\'exprime avec précision et confiance dans toutes les situations de communication. Il choisit spontanément le registre et les moyens adéquats (mots, gestes, supports). Son écoute est active et il tient compte des propos des autres pour construire les siens.' },
    { level: 3, text: 'L\'élève maîtrise très bien la communication. Ses messages sont clairs et bien organisés, et il sait les ajuster lorsqu\'on ne le comprend pas. Il participe volontiers aux échanges et respecte systématiquement les règles de la discussion.' },
    { level: 4, text: 'L\'élève communique de manière claire et efficace dans la plupart des situations. Il adapte généralement son langage à son interlocuteur et à l\'objectif visé. Il écoute bien et prend la parole à bon escient, avec quelques maladresses occasionnelles seulement.' },
    { level: 5, text: 'L\'élève s\'exprime correctement et se fait comprendre sans difficulté. Il participe régulièrement aux échanges et respecte les tours de parole. Il peut encore gagner en précision du vocabulaire ou en structuration de ses idées dans les situations plus complexes.' },
    { level: 6, text: 'L\'élève communique de façon satisfaisante. Ses messages sont globalement compréhensibles et il écoute ses camarades. L\'adaptation de son discours à la situation n\'est pas encore systématique, mais elle progresse bien.' },
    { level: 7, text: 'L\'élève maîtrise les bases de la communication. Il s\'exprime de manière compréhensible et respecte le plus souvent les règles de la discussion. Il doit encore travailler l\'organisation de ses idées et le choix des moyens les plus adaptés.' },
    { level: 8, text: 'L\'élève communique correctement dans les situations familières. Dans des contextes moins habituels ou plus exigeants, ses messages manquent parfois de clarté. Il écoute généralement bien, mais reformule encore peu ce qu\'il a entendu.' },
    { level: 9, text: 'L\'élève parvient à se faire comprendre, mais son discours est parfois désordonné ou incomplet. Il a besoin d\'être guidé pour structurer ses idées et choisir les mots justes. Sa participation aux échanges est irrégulière.' },
    { level: 10, text: 'L\'élève communique de manière inégale selon les situations. Il s\'exprime plus facilement avec ses proches qu\'en grand groupe. L\'écoute des autres est encore fluctuante et les règles d\'échange doivent régulièrement être rappelées.' },
    { level: 11, text: 'L\'élève rencontre des difficultés à exprimer clairement sa pensée, même si l\'intention de communiquer est présente. Son vocabulaire et ses formulations restent limités. Il progresse avec l\'accompagnement de l\'enseignant et des pairs.' },
    { level: 12, text: 'L\'élève communique avec un soutien régulier. Il participe aux échanges lorsqu\'il est sollicité, mais prend rarement l\'initiative de la parole. Ses messages sont souvent courts et nécessitent des précisions pour être compris.' },
    { level: 13, text: 'L\'élève éprouve des difficultés marquées à adapter son message à la situation. Il lui arrive de couper la parole ou de ne pas tenir compte de l\'interlocuteur. La compréhension de ses propos demande souvent des questions complémentaires.' },
    { level: 14, text: 'L\'élève a du mal à organiser et à transmettre ses idées, à l\'oral comme à l\'écrit. Son écoute est limitée et il se montre peu attentif aux réactions des autres. Un accompagnement soutenu est nécessaire pour progresser.' },
    { level: 15, text: 'L\'élève communique peu spontanément et se réfugie souvent dans le silence ou dans des réponses très brèves. Lorsqu\'il s\'exprime, ses messages sont difficiles à comprendre sans aide. Des stratégies ciblées sont à mettre en place.' },
    { level: 16, text: 'L\'élève communique de manière très fragile. Il ne respecte que rarement les règles de la discussion et peine à écouter ses camarades. Ses messages sont souvent confus et ne répondent pas toujours à la situation.' },
    { level: 17, text: 'L\'élève ne parvient que très rarement à se faire comprendre sans un soutien constant. Il a besoin d\'un adulte pour formuler ses besoins et ses idées. L\'écoute des autres est quasi inexistante.' },
    { level: 18, text: 'L\'élève rencontre des difficultés importantes dans toutes les situations de communication. Il s\'exprime très peu ou de façon inadaptée et n\'utilise pas les moyens à sa disposition pour se faire comprendre. Un suivi spécifique est indispensable.' },
    { level: 19, text: 'L\'élève ne communique pratiquement pas avec les autres, ou le fait de manière inappropriée, ce qui perturbe les échanges. Les règles élémentaires de la communication ne sont pas acquises, malgré les rappels répétés.' },
    { level: 20, text: 'L\'élève ne maîtrise pas du tout la communication. Il n\'exprime pas ses idées ni ses besoins de façon compréhensible et n\'écoute pas les autres. Un accompagnement individualisé et des mesures de soutien spécifiques sont nécessaires.' },
  ],
  collaboration: [
    { level: 1, text: 'L\'élève collabore de manière exemplaire. Il prend naturellement sa place dans le groupe, encourage ses camarades, partage les tâches équitablement et propose des solutions pour faire avancer le projet. Il est un véritable moteur pour l\'ensemble de l\'équipe.' },
    { level: 2, text: 'L\'élève travaille avec tous ses camarades avec facilité et respect. Il écoute les avis divergents, négocie volontiers et sait s\'adapter aux besoins du groupe. Il assume pleinement ses responsabilités et aide spontanément ceux qui en ont besoin.' },
    { level: 3, text: 'L\'élève maîtrise très bien le travail en groupe. Il contribue activement, respecte les rôles attribués et favorise un climat positif. Les désaccords sont gérés de manière constructive.' },
    { level: 4, text: 'L\'élève collabore efficacement dans la plupart des situations. Il participe activement, tient compte des idées des autres et respecte les règles du groupe. Il peut encore s\'affirmer davantage ou prendre plus d\'initiatives dans la répartition des tâches.' },
    { level: 5, text: 'L\'élève travaille bien en groupe. Il remplit sa part de travail, respecte ses camarades et cherche des compromis en cas de désaccord. Quelques ajustements restent possibles dans l\'écoute de tous les points de vue.' },
    { level: 6, text: 'L\'élève collabore de façon satisfaisante. Il s\'investit dans les activités de groupe et respecte les consignes. Il a parfois besoin d\'un rappel pour partager la parole ou valoriser les contributions des autres.' },
    { level: 7, text: 'L\'élève maîtrise les bases de la collaboration. Il participe aux travaux de groupe et respecte généralement les règles. Il travaille mieux avec certains camarades qu\'avec d\'autres et doit encore apprendre à s\'adapter à tous.' },
    { level: 8, text: 'L\'élève collabore correctement lorsque le cadre est clair et les rôles précisés. Il peut se montrer en retrait ou, au contraire, trop dominant selon les groupes. Il progresse dans la recherche d\'un équilibre.' },
    { level: 9, text: 'L\'élève participe au travail de groupe, mais sa contribution est irrégulière. Il dépend parfois du groupe pour avancer ou, à l\'inverse, a tendance à vouloir tout faire seul. Un accompagnement ponctuel l\'aide à trouver sa place.' },
    { level: 10, text: 'L\'élève collabore de manière inégale. Il accepte difficilement les idées qui diffèrent des siennes et les désaccords tournent parfois au conflit. Avec des médiations de l\'adulte, il parvient à retrouver un fonctionnement constructif.' },
    { level: 11, text: 'L\'élève a besoin d\'un soutien régulier pour travailler avec les autres. Il participe de manière limitée et doit être encouragé à prendre sa part de responsabilité. Les règles de vie du groupe sont partiellement respectées.' },
    { level: 12, text: 'L\'élève rencontre des difficultés à s\'intégrer dans un groupe de travail. Il privilégie souvent le travail individuel et s\'investit peu dans les projets communs. Sa collaboration reste fragile et dépend de l\'étayage de l\'enseignant.' },
    { level: 13, text: 'L\'élève collabore difficilement. Il tient peu compte des avis de ses camarades et se désintéresse parfois de l\'objectif collectif. Les conflits sont fréquents et nécessitent une intervention d\'un adulte.' },
    { level: 14, text: 'L\'élève a du mal à assumer sa part de travail dans un groupe, ce qui pénalise l\'équipe. Il se montre peu respectueux des rôles et des consignes. Une réflexion sur le fonctionnement du groupe est à mener avec lui.' },
    { level: 15, text: 'L\'élève ne s\'engage que rarement dans une démarche collective. Il se tient à l\'écart ou perturbe le travail des autres. La confiance des camarades envers lui reste à construire.' },
    { level: 16, text: 'L\'élève collabore de manière très fragile. Il ne respecte que partiellement les règles du travail en groupe et les tensions avec ses pairs sont récurrentes. Un accompagnement soutenu est nécessaire.' },
    { level: 17, text: 'L\'élève ne parvient quasiment pas à travailler avec les autres. Il refuse souvent de participer ou s\'oppose systématiquement aux propositions du groupe. Seul un cadre très structuré permet de brèves collaborations.' },
    { level: 18, text: 'L\'élève éprouve de grandes difficultés dans toutes les situations de collaboration. Il ne partage ni tâches ni idées et n\'écoute pas ses camarades. Les travaux de groupe doivent être fortement encadrés.' },
    { level: 19, text: 'L\'élève ne collabore pas, malgré les consignes et les encouragements répétés. Son attitude perturbe régulièrement le groupe et empêche la réalisation des projets communs. Des mesures d\'accompagnement spécifiques sont indispensables.' },
    { level: 20, text: 'L\'élève ne maîtrise pas du tout la collaboration. Il refuse ou est incapable de travailler avec les autres, ne respecte pas les règles du groupe et entre fréquemment en conflit. Un suivi individualisé est nécessaire.' },
  ],
  critical_thinking: [
    // YP-76 : « Pensée critique » n'est plus proposée dans l'interface ; les
    // textes restent en référence le temps de la transition, jamais affichés.
    { level: 1, text: 'L\'élève fait preuve d\'une pensée critique remarquable. Il questionne spontanément les informations, compare différentes sources et distingue sans difficulté les faits des opinions. Il argumente avec rigueur, nuance son point de vue et sait le remettre en question lorsque de meilleurs arguments lui sont présentés.' },
    { level: 2, text: 'L\'élève analyse les situations avec profondeur et pertinence. Il pose des questions judicieuses, vérifie ses informations et justifie ses choix de façon claire. Il accepte volontiers de réviser sa position.' },
    { level: 3, text: 'L\'élève maîtrise très bien la pensée critique. Il identifie les arguments d\'un texte ou d\'un discours et en évalue la solidité. Ses jugements sont fondés et il sait prendre en compte plusieurs points de vue.' },
    { level: 4, text: 'L\'élève développe un esprit critique solide. Il se demande régulièrement d\'où viennent les informations et justifie la plupart de ses opinions. Il peut encore approfondir l\'analyse des arguments contraires aux siens.' },
    { level: 5, text: 'L\'élève porte un regard critique pertinent sur les informations qu\'on lui donne. Il argumente de façon cohérente et distingue souvent faits et opinions. Ses jugements gagneraient à s\'appuyer sur davantage de sources.' },
    { level: 6, text: 'L\'élève fait preuve d\'un bon esprit critique dans les situations familières. Il pose des questions et justifie ses choix, parfois avec l\'aide de l\'enseignant. Il progresse dans l\'évaluation de la fiabilité des sources.' },
    { level: 7, text: 'L\'élève maîtrise les bases de la pensée critique. Il est capable de donner son avis et de l\'expliquer simplement. Il doit encore apprendre à vérifier les informations et à considérer d\'autres points de vue.' },
    { level: 8, text: 'L\'élève commence à questionner ce qu\'il lit ou entend. Ses arguments sont souvent simples et peu développés. Il distingue parfois les faits des opinions avec un guidage de l\'adulte.' },
    { level: 9, text: 'L\'élève exprime son opinion, mais la justifie encore peu. Il accepte facilement les informations proposées sans toujours les remettre en question. Des questionnements guidés l\'aident à aller plus loin.' },
    { level: 10, text: 'L\'élève fait preuve d\'un esprit critique inégal. Dans certains domaines, il pose de bonnes questions ; dans d\'autres, il adopte spontanément l\'avis du groupe ou de l\'adulte. La vérification des sources n\'est pas encore un réflexe.' },
    { level: 11, text: 'L\'élève a besoin d\'un soutien régulier pour analyser une information. Il confond encore souvent faits, opinions et croyances. Ses arguments reposent sur l\'intuition plutôt que sur des éléments vérifiables.' },
    { level: 12, text: 'L\'élève peine à prendre du recul face aux informations. Il retient généralement la première réponse rencontrée sans l\'interroger. Il est capable d\'évoluer lorsqu\'on lui pose des questions ciblées.' },
    { level: 13, text: 'L\'élève éprouve des difficultés à argumenter. Ses propos sont souvent des affirmations sans justification. Il a du mal à comprendre qu\'un point de vue différent du sien puisse être valable.' },
    { level: 14, text: 'L\'élève remet rarement en question ce qu\'il lit, voit ou entend. Il se laisse facilement influencer par les avis des autres ou par les médias. Un travail sur la fiabilité des informations est nécessaire.' },
    { level: 15, text: 'L\'élève ne distingue pas encore clairement les faits des opinions. Il refuse souvent d\'envisager d\'autres points de vue et défend ses idées sans arguments. Un accompagnement régulier est requis.' },
    { level: 16, text: 'L\'élève a de grandes difficultés à analyser une situation ou une information. Ses réponses sont très peu élaborées et il se contente de répéter ce qu\'il a entendu. Il a besoin de questions très guidées pour réfléchir.' },
    { level: 17, text: 'L\'élève ne questionne pratiquement jamais les informations qui lui sont données. Il n\'argumente pas ses choix et ne voit pas l\'intérêt de justifier son opinion. Des activités simples et guidées sont à privilégier.' },
    { level: 18, text: 'L\'élève rencontre des difficultés importantes dans toutes les situations demandant un jugement réfléchi. Il accepte tout sans recul ou rejette tout sans raison. L\'accompagnement doit rester très étroit.' },
    { level: 19, text: 'L\'élève ne parvient presque jamais à formuler un avis argumenté, même avec une aide importante. Il ne fait pas la distinction entre information fiable et information douteuse. Des mesures de soutien spécifiques sont à envisager.' },
    { level: 20, text: 'L\'élève ne maîtrise pas du tout la pensée critique. Il ne questionne ni n\'analyse les informations et ne justifie pas ses opinions, même avec un accompagnement soutenu. Un suivi individualisé est nécessaire.' },
  ],
  // YP-76 : Pensée créatrice — 20 textes modèles fournis dans
  // Textes_modeles_capacites_transversales_PER.docx (à intégrer dès réception
  // du contenu, l'extraction du document transmis ayant échoué).
  creative_thinking: [],
  reflective_approach: [
    { level: 1, text: 'L\'élève fait preuve d\'une démarche réflexive remarquable. Il prend spontanément du recul sur ses actions, identifie avec précision ses réussites, ses difficultés et leurs causes. Il en tire des conclusions concrètes qu\'il met en œuvre pour progresser.' },
    { level: 2, text: 'L\'élève analyse son travail et son comportement avec lucidité. Il sait expliquer ce qu\'il a bien fait, ce qu\'il pourrait améliorer et comment s\'y prendre. Il se fixe des objectifs réalistes et les réajuste de lui-même.' },
    { level: 3, text: 'L\'élève maîtrise très bien la démarche réflexive. Il revient volontiers sur ses actions, reconnaît ses erreurs et s\'en sert pour avancer. Il accueille les remarques de façon constructive et les utilise à bon escient.' },
    { level: 4, text: 'L\'élève a une bonne capacité de recul sur ses apprentissages. Il identifie généralement ses points forts et ses difficultés, et propose des pistes d\'amélioration pertinentes. Il peut encore gagner en précision dans l\'analyse des causes.' },
    { level: 5, text: 'L\'élève réfléchit régulièrement à sa façon de travailler. Il formule des constats justes sur ses réussites et ses erreurs. Il se fixe des objectifs qu\'il pense atteindre, avec parfois une aide pour les rendre plus concrets.' },
    { level: 6, text: 'L\'élève fait preuve d\'une réflexion satisfaisante sur son travail. Il reconnaît ses erreurs et accepte les conseils. Ses analyses restent parfois générales et gagneraient à être plus détaillées.' },
    { level: 7, text: 'L\'élève maîtrise les bases de la démarche réflexive. Il est capable de dire ce qu\'il a réussi ou raté, mais explique plus difficilement pourquoi. Il met en œuvre certains changements après discussion avec l\'enseignant.' },
    { level: 8, text: 'L\'élève revient sur son travail lorsqu\'on l\'y invite. Il identifie ses réussites plus facilement que ses difficultés. Il a besoin d\'un questionnement guidé pour envisager des pistes d\'amélioration.' },
    { level: 9, text: 'L\'élève réfléchit à son travail de façon superficielle. Ses constats sont brefs (« j\'ai bien/mal réussi ») et peu argumentés. Il commence à comprendre l\'intérêt de l\'auto-évaluation.' },
    { level: 10, text: 'L\'élève fait preuve d\'une démarche réflexive inégale. Il lui arrive de reconnaître ses erreurs, mais il les attribue encore souvent à des causes extérieures (fatigue, consignes, camarades). La mise en œuvre de changements reste occasionnelle.' },
    { level: 11, text: 'L\'élève a besoin d\'un accompagnement régulier pour prendre du recul. Son auto-évaluation est souvent décalée par rapport à la réalité, en la surestimant ou en la sous-estimant. Il progresse grâce aux échanges individuels.' },
    { level: 12, text: 'L\'élève peine à identifier ses points forts et ses difficultés. Il comprend l\'intérêt de se questionner, mais ses réponses restent vagues. Des outils concrets (grilles, questions modèles) lui sont utiles.' },
    { level: 13, text: 'L\'élève réfléchit rarement de manière autonome sur son travail. Les erreurs sont vécues comme des échecs plutôt que comme des occasions d\'apprendre. Il se montre parfois réticent aux remarques.' },
    { level: 14, text: 'L\'élève a du mal à reconnaître ses erreurs et à en discuter. Il se justifie ou se décourage facilement. Les moments de retour sur ses apprentissages doivent être fortement guidés.' },
    { level: 15, text: 'L\'élève ne revient pratiquement jamais sur ses actions. Il répète souvent les mêmes erreurs sans en identifier la cause. Il a besoin d\'un adulte pour faire le lien entre ses actes et leurs conséquences.' },
    { level: 16, text: 'L\'élève éprouve de grandes difficultés à prendre du recul. Il refuse fréquemment de parler de son travail et n\'identifie ni ses réussites ni ses difficultés. Un accompagnement soutenu est nécessaire.' },
    { level: 17, text: 'L\'élève ne s\'auto-évalue quasiment pas. Ses réponses aux questions de réflexion sont inexistantes ou sans rapport avec la situation. Il ne perçoit pas encore l\'utilité de cette démarche.' },
    { level: 18, text: 'L\'élève rencontre des difficultés importantes dans toute démarche de retour sur soi. Il rejette les remarques et ne se projette pas dans l\'amélioration. Un suivi étroit et des outils très simples sont à privilégier.' },
    { level: 19, text: 'L\'élève ne parvient pas à réfléchir à ses actions, même avec une aide individuelle. Il ne fait aucun lien entre son comportement, son travail et les résultats obtenus. Des mesures de soutien spécifiques sont à envisager.' },
    { level: 20, text: 'L\'élève ne maîtrise pas du tout la démarche réflexive. Il n\'identifie ni ses réussites, ni ses erreurs, ni ses besoins, même avec un accompagnement soutenu. Un suivi individualisé est indispensable.' },
  ],
  learning_strategies: [
    { level: 1, text: 'L\'élève maîtrise parfaitement ses stratégies d\'apprentissage. Il s\'organise de façon autonome, planifie son travail, choisit les méthodes les plus adaptées et ajuste ses stratégies lorsqu\'elles ne fonctionnent pas. Il persévère face à la difficulté et transfère ses méthodes d\'une discipline à l\'autre.' },
    { level: 2, text: 'L\'élève utilise de manière efficace un large éventail de stratégies. Il gère très bien son temps, son matériel et ses priorités. Il sait demander de l\'aide à bon escient et se montre très persévérant.' },
    { level: 3, text: 'L\'élève apprend avec méthode et autonomie. Il comprend les consignes, planifie ses tâches et utilise différents outils pour mémoriser et comprendre. Il corrige ses erreurs de lui-même et s\'en sert pour progresser.' },
    { level: 4, text: 'L\'élève dispose de stratégies d\'apprentissage solides. Il s\'organise bien, travaille régulièrement et persévère dans les tâches difficiles. Il peut encore diversifier ses méthodes face à des situations nouvelles.' },
    { level: 5, text: 'L\'élève utilise des stratégies adaptées dans la plupart des situations. Il s\'organise correctement et termine généralement ses tâches dans les délais. Il sollicite de l\'aide au bon moment, avec quelques hésitations parfois.' },
    { level: 6, text: 'L\'élève travaille de manière satisfaisante. Il connaît plusieurs moyens d\'apprendre (relire, reformuler, schématiser) mais ne choisit pas toujours le plus pertinent. Son organisation s\'améliore régulièrement.' },
    { level: 7, text: 'L\'élève maîtrise les stratégies de base. Il suit les consignes, organise son matériel et fournit un effort constant. Il a encore besoin de rappels pour planifier les tâches plus longues ou plus complexes.' },
    { level: 8, text: 'L\'élève utilise quelques stratégies d\'apprentissage, mais surtout dans les situations qu\'il connaît. Il hésite à en changer quand elles ne fonctionnent pas. Son autonomie s\'affirme avec un accompagnement ponctuel.' },
    { level: 9, text: 'L\'élève s\'organise de façon variable. Il lui arrive d\'oublier du matériel ou de sous-estimer le temps nécessaire à une tâche. Sa persévérance dépend de l\'intérêt qu\'il porte à l\'activité.' },
    { level: 10, text: 'L\'élève a besoin de soutien régulier pour planifier et mener à bien son travail. Il utilise peu de méthodes pour apprendre ou mémoriser. Il progresse avec des outils d\'organisation (agenda, liste de tâches) proposés par l\'enseignant.' },
    { level: 11, text: 'L\'élève éprouve des difficultés à choisir une stratégie adaptée à la tâche. Il commence souvent sans analyser la consigne et se décourage devant les obstacles. Des encouragements et un guidage réguliers l\'aident à poursuivre.' },
    { level: 12, text: 'L\'élève travaille de manière peu organisée. Il a du mal à estimer le temps nécessaire et à gérer son matériel. Il dépend largement de l\'adulte pour démarrer et terminer ses tâches.' },
    { level: 13, text: 'L\'élève a une utilisation limitée des stratégies d\'apprentissage. Il se contente souvent de la méthode la plus simple, même si elle n\'est pas efficace. Il abandonne facilement devant la difficulté.' },
    { level: 14, text: 'L\'élève rencontre des difficultés notables à s\'organiser et à persévérer. Ses tâches sont fréquemment inachevées ou non rendues. Il a besoin de consignes fractionnées et de contrôles réguliers.' },
    { level: 15, text: 'L\'élève ne dispose que de très peu de stratégies pour apprendre. Il demande rarement de l\'aide et reste bloqué lorsqu\'il ne comprend pas. Une aide très structurée est nécessaire pour qu\'il avance.' },
    { level: 16, text: 'L\'élève éprouve de grandes difficultés à entrer dans les apprentissages de manière autonome. Il ne planifie pas son travail et oublie régulièrement le matériel ou les consignes. Son manque de persévérance freine fortement ses progrès.' },
    { level: 17, text: 'L\'élève n\'utilise quasiment aucune stratégie d\'apprentissage. Il ne parvient pas à travailler sans la présence constante d\'un adulte. Il abandonne la tâche dès qu\'elle devient difficile.' },
    { level: 18, text: 'L\'élève ne s\'organise pas et ne comprend que rarement ce qu\'on attend de lui. Les méthodes proposées ne sont pas appliquées, même après plusieurs explications. Un accompagnement étroit et quotidien est indispensable.' },
    { level: 19, text: 'L\'élève ne met en œuvre aucune stratégie pour apprendre, malgré un soutien important. Il ne démarre pas les tâches, ne cherche pas d\'aide et ne fait pas d\'effort de mémorisation. Des mesures de soutien spécifiques sont à envisager.' },
    { level: 20, text: 'L\'élève ne maîtrise pas du tout les stratégies d\'apprentissage. Il n\'est pas en mesure de s\'organiser, de planifier ni de persévérer, même avec un accompagnement individuel soutenu. Un suivi spécifique est indispensable.' },
  ],
};
