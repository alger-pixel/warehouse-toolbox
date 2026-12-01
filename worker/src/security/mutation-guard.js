const READ_ONLY_POST_ROUTES = new Set([
  'ai-command',
  'b044-prepare',
  'b044-recover',
  'b044-reconcile',
  'b044-reconcile-diagnose',
  'client-search',
  'inventory-lookup',
  'inventory-search',
  'location-move-lookup',
  'lookup',
  'picking-detail',
  'picking-search',
  'tineco-inventory',
  'users-get',
  'users-list',
  'users-tools'
]);

export function isMutationRequest(route, routeMatch, method) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
  if (route === 'material-control') return routeMatch?.readOnly !== true;
  if (route === 'projects' || route === 'cases' || route === 'case-categories') return true;
  return !READ_ONLY_POST_ROUTES.has(route);
}

export function productionMutationAllowed(request, env) {
  if (env.FEISHU_DATA_ENVIRONMENT !== 'production') return true;
  return env.WORKER_RUNTIME_ENVIRONMENT === 'production'
    && Boolean(request.cf)
    && typeof env.PRODUCTION_MUTATION_AUTHORIZATION === 'string'
    && env.PRODUCTION_MUTATION_AUTHORIZATION.length >= 32;
}

export function localAuthorizedMutationAllowed(env) {
  return env.FEISHU_DATA_ENVIRONMENT === 'production'
    && env.WORKER_RUNTIME_ENVIRONMENT === 'development'
    && env.MKITE_LOCAL_PRODUCTION_MUTATIONS === 'enabled';
}

// Production-parity local integration is a server-controlled environment boundary,
// not a validation bypass. Only normal Material Control domain routes enter here;
// controllers, actor checks, coordinators, idempotency, and business rules still run.
const MATERIAL_CONTROL_OPERATOR_MUTATIONS = new Set([
  'materials',
  'material',
  'material-picture',
  'production-actions',
  'production-action',
  'production-action-integration',
  'production-action-recipe',
  'production-action-automation',
  'production-action-starting-begin',
  'production-action-starting-resume',
  'check-in',
  'check-out',
  'adjustment'
]);

export function materialControlLocalIntegrationEnabled(env) {
  return localAutomationEnabled(env);
}

export function materialControlLocalIntegrationAllowed(env, routeMatch) {
  return materialControlLocalIntegrationEnabled(env)
    && MATERIAL_CONTROL_OPERATOR_MUTATIONS.has(routeMatch?.action);
}

export function shouldBlockProductionMutation(request, env, route, routeMatch) {
  if (!isMutationRequest(route, routeMatch, request.method)) return false;
  if (env.FEISHU_DATA_ENVIRONMENT === 'local-test') return !((isB044LocalTestMode(env)&&route.startsWith('b044-'))||(isMaterialControlLocalTestMode(env)&&route==='material-control'&&['production-action-starting-begin','production-action-starting-resume'].includes(routeMatch?.action))||(isControlledRealTestMode(env)&&route==='material-control'&&['controlled-real-test-authorize','controlled-real-test-process'].includes(routeMatch?.action)&&routeMatch?.productionActionId==='PA-000001'));
  if(route==='material-control'&&materialControlLocalIntegrationAllowed(env,routeMatch))return false;
  if(controlledOperationNewsMutationAllowed(request,env,route,routeMatch))return false;
  if(controlledDownloadCenterMutationAllowed(request,env,route,routeMatch))return false;
  if(localAuthorizedMutationAllowed(env))return false;
  return !productionMutationAllowed(request, env);
}
import { isB044LocalTestMode } from '../modules/b044-put-away/local-test-data.js';
import {controlledOperationNewsMutationAllowed} from '../modules/operation-news/operation-news-local-e2e.js';
import {controlledDownloadCenterMutationAllowed} from '../modules/download-center/download-center-local-e2e.js';
import {isMaterialControlLocalTestMode} from '../modules/material-control/local-test-data.js';
import {isControlledRealTestMode} from '../modules/material-control/controlled-real-test.js';
import {localAutomationEnabled} from '../modules/material-control/production-automation-runtime.js';
