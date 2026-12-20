// Takes the place of the list of all lights and materials of three. This game uses two lights, and only materials that need no list.
// `vite.config.ts` puts this file there.
import { DirectionalLight, DirectionalLightNode, HemisphereLight, HemisphereLightNode } from 'three/webgpu';
import NodeLibrary from 'three/src/renderers/common/nodes/NodeLibrary.js';

DirectionalLight.registerNode(DirectionalLightNode);
HemisphereLight.registerNode(HemisphereLightNode);

/** An empty list. */
export default NodeLibrary;
