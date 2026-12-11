/** Tests run against the personal 16-week build, the program the hand-checked data comes from. */
import { BLOCK1 } from './program/block1';
import { providePersonal, setPersonalActive } from './program/program';

providePersonal(BLOCK1);
setPersonalActive(true);
