import {contextBridge,ipcRenderer} from 'electron';
import {createClient} from '@shared/client';
contextBridge.exposeInMainWorld('sword',createClient(ipcRenderer));
