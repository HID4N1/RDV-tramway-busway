export interface Mission {
    id: string;
    client_name: string;
    adresse: string;
    date: string;
    statut: 'En attente' | 'En cours' | 'Terminée' | 'Annulée';
    paiement: 'Oui' | 'Non';
    description?: string;
    telephone?: string;
    timeSlot?: string;
    startTime?: string;
    endTime?: string;
    reservation_count?: number;
    focalisation?: string;
    location?: string;
    meeting_point?: string;
    latitude?: number;
    longitude?: number;
  }
  
  export interface Agent {
    id: string;
    username: string;
    nom: string;
    prenom: string;
    telephone: string;
    role: string;
    photo?: string;
  }
  
  export interface ProblemReport {
    id: string;
    missionId: string;
    description: string;
    date: string;
    statut: 'En cours' | 'Résolu';
  }
  
  export interface LoginCredentials {
    username: string;
    password: string;
  }
  
  export interface Reservation {
    id: string;
    missionId: string;
    numero: string;
    date: string;
    statut: 'En attente' | 'Confirmée' | 'Annulée' | 'Terminée';
    heure?: string;
    lieu?: string;
    meetingPoint?: string;
    description?: string;
    clientName?: string;
    clientPhone?: string;
    availability?: string;
    numeroSupport?: string;
    total?: number;
    ticketImage?: string;
  }