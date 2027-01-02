/** Filter controls share one height, so a row of them lines up: 40px by touch, 36px on a desktop.
 * 16px text by touch, as iOS zooms the page into a smaller field. */
export const CONTROL_HEIGHT = "h-10 lg:h-9";

export const FIELD =
  `${CONTROL_HEIGHT} text-base lg:text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-beveren-500`;

/** The card a page's filters sit in. */
export const FILTER_CARD = "bg-white dark:bg-gray-800 rounded-xl p-3 border border-gray-200 dark:border-gray-700";

/** The strip and the title at the top of a page: white by touch, tinted on a desktop. */
export const PAGE_HEADER =
  "bg-white dark:bg-gray-900 lg:bg-beveren-50 lg:dark:bg-gray-800 lg:shadow-sm border-b border-gray-200 dark:border-gray-700";
export const PAGE_TITLE = "text-lg lg:text-2xl font-bold text-gray-900 dark:text-white";
