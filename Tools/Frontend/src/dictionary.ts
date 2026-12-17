import base from './locales/zh-CN.json';
import generation from './locales/generation-extra.json';
import editors from './locales/editors-extra.json';
import scriptAuthoring from './locales/script-authoring-extra.json';
import menus from './locales/menus-extra.json';
import panels from './locales/panels-extra.json';
import settings from './locales/settings-extra.json';
import viewers from './locales/viewers-extra.json';
import canvasActions from './locales/canvas-actions-022.json';
import shelfActions from './locales/shelf-actions.json';
import panelActions from './locales/panel-actions-022.json';
import settingsActions from './locales/settings-actions-022.json';
import settingsPreview2 from './locales/settings-preview2.json';
import mediaDetails from './locales/media-details.json';
import editorConnection from './locales/editor-connection.json';
import panelDetails from './locales/panel-details.json';
import agentSession from './locales/agent-session.json';
import agentWork from './locales/agent-work.json';
import canvas1 from './locales/canvas-1.json';
import v1Settings from './locales/v1-canvas-settings.json';
import v1Models from './locales/v1-model-settings.json';
import setupFlow from './locales/v1-setup-flow.json';
import v1Workspace from './locales/v1-workspace.json';
import v1Menus from './locales/v1-menus.json';
import v1Details from './locales/v1-details.json';

export const dictionary = [...agentWork, ...v1Settings, ...v1Models, ...setupFlow, ...v1Workspace, ...v1Menus, ...v1Details,
  ...canvas1, ...agentSession, ...editorConnection, ...panelDetails, ...mediaDetails, ...canvasActions, ...panelActions, ...settingsPreview2, ...settingsActions, ...shelfActions, ...generation, ...editors, ...scriptAuthoring, ...viewers, ...menus, ...panels, ...settings, ...base];
