
/*
 * SITE
 * Page | Clinic
 *
 */

import { IModule, Page } from "@sygnal/sse";
import { Filter } from "../filter";



export class ClinicPage implements IModule {

    filter: Filter;

    constructor() {

        this.filter = new Filter();

    }

    setup() {

    }

    exec() {

        // Service category filter buttons
        this.filter.setup();

    }

}





