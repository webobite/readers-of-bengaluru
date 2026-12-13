// Registers every built district (import once, early). Cubbon Park is the default.
import './koramangala'
import './cubbon'
import './hsr'
import { activateDistrict } from './active'

activateDistrict('cubbon')
