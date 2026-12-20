// Only the 3D mathematics is used: a real perspective camera, a group and
// vectors. Importing these modules directly keeps the WebGL renderer, which
// this extension does not need, out of the script loaded on every page.
export {Vector3} from 'three/src/math/Vector3.js';
export {Box3} from 'three/src/math/Box3.js';
export {PerspectiveCamera} from 'three/src/cameras/PerspectiveCamera.js';
export {Group} from 'three/src/objects/Group.js';
