import {getStore} from '@netlify/blobs';
import {handlePresentation} from '../../features/private-presentation/server.mjs';
export default (request: Request) => handlePresentation(request, getStore({name:'plexa-private-presentations', consistency:'strong'}));
export const config = {path: ['/review/bet365', '/review/bet365/*']};
