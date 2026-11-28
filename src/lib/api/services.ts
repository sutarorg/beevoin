import "server-only";
import { apiRequest } from "./client";
import { endpoints, type ContactRequest, type ContactResponse, type HelpRequest, type HelpResponse } from "./contracts";

export const supportApi = {
  contact: (body: ContactRequest) => apiRequest<ContactResponse>(endpoints.contact, { body }),
  helpRequest: (body: HelpRequest) => apiRequest<HelpResponse>(endpoints.helpRequest, { body }),
};
