'use strict';
(() => {
  // Each print has its own colour blocks. Leave the upper right clear for
  // the title and the vertical byline, both typeset by the bookshelf.
  const ns = 'http://www.w3.org/2000/svg';
  let serial = 0;
  function woodcut(book) {
    const id = 'woodcut-' + ++serial;
    function draw(type, attrs, parent) {
      const el = document.createElementNS(ns, type);
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
      if (parent) parent.appendChild(el);
      return el;
    }
    const svg = draw('svg', {
      viewBox: '0 0 200 284',
      preserveAspectRatio: 'xMidYMid slice',
      'aria-hidden': 'true',
      focusable: 'false',
    });
    const defs = draw('defs', {}, svg);
    let layer = svg;
    const block = (fill, d, opacity = 1) => draw('path', { fill, d, opacity }, layer);
    const cut = (stroke, d, width = 0.65, opacity = 1) =>
      draw(
        'path',
        { fill: 'none', stroke, d, opacity, 'stroke-width': width, 'stroke-linecap': 'round' },
        layer,
      );
    const disc = (fill, cx, cy, r, opacity = 1) => draw('circle', { fill, cx, cy, r, opacity }, layer);
    function wash(...stops) {
      const gradient = draw('linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
      for (const [offset, color] of stops) draw('stop', { offset, 'stop-color': color }, gradient);
      block('url(#' + id + ')', 'M0 0H200V284H0Z');
    }
    function geese(x, y, colour) {
      const birds = block(
        colour,
        'M0 4Q6 3 10 6Q13 1 19 0Q12 4 10 9Q6 5 0 4M21 10Q26 9 29 12Q33 8 38 9Q32 10 29 14Q25 11 21 10M8 20L13 21Q15 18 20 18Q15 20 13 23Z',
      );
      birds.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(.64)');
    }
    function riverNight() {
      const ink = '#271720',
        wood = '#52202a',
        straw = '#e9915b',
        ivory = '#ffdfa1';
      wash([0, '#611d26'], [0.38, '#95362d'], [0.65, '#d16545'], [1, '#59202b']);
      disc(ivory, 54, 81, 27);
      block(
        '#a94336',
        'M4 68L36 66L49 68L34 69L56 70H4M36 93L64 92L87 89L81 92L104 94L65 95L53 97H45L62 94Z',
      );
      cut(ivory, 'M17 71H47M45 89H80M58 98H90M72 96H105M13 123H81M34 125H94', 0.63, 0.68);
      geese(65, 39, ink);
      // River town and the cut-out arch beyond the tavern.
      block(
        '#9c3f38',
        'M0 135L34 127L86 150L102 142L109 143L123 134L141 139L159 125L172 128L191 119L204 121V182H0Z',
      );
      block(
        wood,
        'M0 163L62 140L74 152L100 146L104 149L109 149V142H113V149L135 155L131 157V180H0ZM161 174V151L154 153L179 140L207 148V180Z',
      );
      block(straw, 'M96 156H102V163H96ZM105 156H117V161H105ZM174 151H177V160H174ZM181 150H185V160H181Z');
      block(
        ink,
        'M82 183Q123 150 153 156Q186 158 206 184H177C166 159 133 158 122 184ZM0 176H132L111 188L58 190L0 194ZM170 181H205V193L157 187Z',
      );
      cut(
        ink,
        'M94 170Q151 124 201 174M114 166V157M123 161V152M133 158V149M144 157V147M155 157V148M166 159V150M177 161V155M188 169V162',
        1.8,
      );
      cut(straw, 'M121 169Q149 142 183 171M129 169Q150 152 175 169', 0.8);
      // Curled eaves, gables, lattice and hanging lantern.
      block(
        ink,
        'M-8 93Q4 103 34 105L36 99L41 99Q41 105 51 107L85 128Q94 133 106 127L100 137L85 142V181H-8Z',
      );
      block('#ac4b37', 'M-4 126L38 118L53 141L76 143V176L-6 174Z');
      block(ivory, 'M20 141L44 137V166H20ZM51 144H70V167H51Z');
      cut(ink, 'M4 135L50 129M16 133V177M48 136V181M74 142V183M14 168L78 169', 3.8);
      cut(
        ink,
        'M19 148L44 145M20 154H44M26 140V167M32 138V167M39 138V167M56 143V168M64 143V168M50 150H71M50 155H71M93 134V149',
        1.35,
      );
      cut(straw, 'M0 104Q16 110 38 109L83 133L99 132M44 115L83 136H96M6 170L71 173M10 174L85 177', 1.1);
      cut(
        '#b35942',
        'M20 111L13 119M26 111L18 119M32 110L24 118M38 111L31 117M46 117L41 120M55 122L49 126M62 126L56 131M68 129L64 134M75 132L70 136M81 135L77 138',
      );
      block('#f5793d', 'M90 144H96Q105 153 96 163H90Q81 153 90 144');
      cut(ivory, 'M92 146Q87 154 92 161M94 146Q98 153 94 161M87 153H99M93 163V170', 1.1);
      cut(ink, 'M90 144H96M90 163H96', 2);
      // Patches of broken moonlight and the mooring bank.
      block(
        wood,
        'M0 195L42 193L15 198L70 201L29 204L44 207L0 211ZM204 197L150 196L183 199L142 201L202 204ZM1 252L76 260L18 265L99 277L0 285Z',
      );
      cut(
        ivory,
        'M47 194H83M36 197H59M69 197H87M52 200H81M48 204H69M29 208H52M57 208H73M41 211H87M63 214H71M37 218H66M23 222H46M53 222H73M30 226H61M20 232H51M30 235H46M35 242H75M25 246H57M49 250H91M36 256H59M114 186H171M133 189H160M91 193H117',
        1.15,
        0.89,
      );
      cut('#f5b270', 'M78 102H96M84 105H112M95 111H124M165 112H196M173 116H201', 0.6, 0.68);
      // A black-awning boat with scalloped bamboo ribs.
      block(
        ink,
        'M45 221Q60 226 76 226V217Q83 191 108 201L126 208Q137 212 136 224L149 223L150 214L152 213L153 206L151 203L155 198L159 204L164 204L164 211L160 219L162 222L175 220L188 216Q182 225 172 230L77 235Q57 232 45 221',
      );
      block(ivory, 'M81 225L82 217Q87 201 96 215L98 225Z');
      cut(
        straw,
        'M78 219Q85 188 110 204M100 224Q101 203 84 208M109 224Q109 204 98 202M120 224Q120 209 111 204M131 223Q133 213 123 208M62 228Q104 234 179 222M76 237L151 234M165 231H190M80 240H126M105 243H174M92 249H149',
        1.2,
      );
      block(ink, 'M143 199L154 191L164 198L157 199L157 205H151L150 200Z');
      cut(ink, 'M142 178L183 244', 1.45);
      cut(
        straw,
        'M183 242L195 243M155 248H182M137 254H190M68 265H118M126 265H142M104 271H165M135 277H188',
        0.9,
      );
      block(
        ink,
        'M-5 223Q12 227 21 213L24 228L28 218L30 233L41 247L24 240L34 256L55 269L82 273L94 287H-6ZM205 245L187 253L197 254L178 262L190 262L164 272L179 272L123 286H205Z',
      );
    }
    function pilgrimage() {
      const ink = '#341e21',
        rust = '#793522',
        gold = '#e59958',
        mist = '#f8d699';
      wash([0, '#653321'], [0.39, '#a14d27'], [0.68, '#ea9952'], [1, '#b05228']);
      disc('#fbcb7c', 51, 125, 41);
      // Narrow cuts echo the striations of hand-carved wood.
      block(
        '#d98647',
        'M6 86L64 80L54 84L92 84L24 89ZM39 106L60 105L70 102H97L81 105H110L76 108ZM0 118L25 116L34 118Z',
      );
      cut(
        mist,
        'M16 91L71 86M72 88H100M10 114H36M22 111H46M75 110H101M70 112H78M125 135H193M155 131H203',
        0.7,
        0.7,
      );
      geese(61, 57, '#f4bc78');
      block(
        '#b15832',
        'M0 123L10 114L30 131L65 147L81 134L93 117L101 125L109 124L119 141L131 138L144 151L163 132L172 135L183 114L191 119L200 102V195H0Z',
      );
      block(
        '#883926',
        'M0 121L15 138L30 170L90 157L110 137L122 146L132 159L142 157L158 174L177 141L184 146L201 124V205H0Z',
      );
      cut(
        gold,
        'M88 143L94 123L105 138M85 143L95 126M114 147L131 169M179 142L184 130L188 143M191 159L198 134',
      );
      // Pavilion roofs with turned-up corners and a gold finial.
      block(ink, 'M38 160L41 136L45 134L48 92H53L59 136L63 139L66 161Z');
      for (let i = 0; i < 5; i++) {
        const y = 98 + i * 10,
          w = 11 + i * 3;
        block(
          ink,
          `M${50 - w} ${y - 2}q4 4 ${w} ${-4 - i * 0.3}q${w - 3} ${8 + i * 0.3} ${w} ${4 + i * 0.3}l-3 5H${53 - w}Z`,
        );
        cut(mist, `M${52 - w} ${y}q${w / 2} 3 ${w - 2} -4M47 ${y + 4}v2m4-2v2`, 1);
      }
      cut(ink, 'M50 95V79M47 88H53M48 85H52', 1.4);
      disc(ink, 50, 82, 1.8);
      block(
        '#4d2722',
        'M0 115L12 121L21 142L36 144L38 140L47 144L57 142L68 147L76 158L74 166L88 188L102 194L-1 201Z',
      );
      block(rust, 'M22 145L34 147L42 159L53 177L52 154L48 147L64 150L69 163L68 175L81 191L52 182L24 175Z');
      cut(
        gold,
        'M13 127L20 150L32 163L37 173M22 153L21 161L36 180M43 146L49 163L51 177M56 150L62 167L61 176M60 151L66 166L66 183M67 151L71 169L77 181M7 157L18 169L20 178',
        0.84,
      );
      // Banks of cloud wind down between the two ridges.
      block(
        mist,
        'M200 150C173 160 183 170 154 170C148 155 120 160 128 172Q118 169 114 177Q79 172 57 185C79 179 102 184 106 187C63 185 54 204 27 196Q12 192 0 196V217C39 216 69 191 112 192Q150 191 169 182L200 181Z',
      );
      cut(
        '#b1663e',
        'M193 163Q170 177 147 173C145 159 122 165 136 175C119 173 133 184 104 181M148 168C150 182 183 174 201 167M140 167Q135 171 144 175Q157 182 180 178M86 190Q124 185 126 181M9 209Q48 205 57 199M116 189Q147 183 149 180',
        0.85,
      );
      block(
        '#9a4b2d',
        'M0 207L38 211L59 203L83 214L90 210L112 214L128 205L142 210L152 188L163 194L173 174L184 176L199 156V239H0Z',
      );
      block('#602622', 'M127 243L141 216L149 223L171 189L178 196L192 173L200 173V279Z');
      cut(
        gold,
        'M146 225L166 199L158 213L177 204M164 222L174 209L184 200M177 186L183 187L198 170M176 216L182 207L196 187M157 230L168 223',
        0.85,
      );
      block(
        '#e9ad6d',
        'M0 221C54 210 70 230 113 223C117 213 132 213 138 220C149 220 152 224 151 226Q184 222 195 213Q168 237 132 232Q109 251 65 243L0 254Z',
      );
      cut(mist, 'M60 226C116 236 126 217 132 224C148 232 183 223 190 219M94 235L132 228M69 239L105 238', 1.4);
      cut(
        '#f4bd75',
        'M6 196L40 192M4 192H47M70 191Q92 190 104 188M101 179Q113 179 119 176M168 175Q188 172 205 167M123 229Q141 237 160 229',
        0.86,
      );
      // High foreground ridge and spreading pines.
      block(
        ink,
        'M0 172L8 178L24 198L40 210L51 214L58 226L73 225L84 234L96 234L103 242L125 251L116 257L127 279L149 284H0ZM156 285L161 274L173 258L183 258L186 242L201 229V285Z',
      );
      cut(
        ink,
        'M22 204L33 197L30 183L41 179M33 198L50 192L64 192M42 210L60 201L73 203M193 255Q185 242 160 244L151 241',
        2.4,
      );
      block(
        ink,
        'M17 184L24 179L32 177L31 174L38 173L44 175L49 174L55 181L37 182ZM41 194L46 189L57 187L60 185L70 188L74 192L62 193ZM47 202L63 198L76 199L82 204L71 202L66 204ZM133 242L145 238L146 234L150 235L157 233L160 236L169 237L174 242L153 241Z',
      );
      cut(
        '#a25634',
        'M17 208L27 216L33 231L48 236M20 217L27 234L49 242M60 234L74 241L83 253L108 266M75 237L90 248L114 254M74 250L95 268L110 272M48 249L56 259L74 270M182 272L200 249M180 268L189 252',
        1.1,
      );
    }
    function foxfire() {
      const ink = '#101c31',
        blue = '#2d505e',
        paper = '#f8dba1',
        red = '#e95633';
      wash([0, '#12182d'], [0.43, '#233d58'], [0.72, '#537879'], [1, '#20374a']);
      // Old willow, silk cord and the warm glow of a paper lantern.
      block(
        ink,
        'M-4 0H39L24 32L20 47L33 49L46 42L59 44L75 32L63 46L53 53L42 52L37 56L26 56L11 63L0 86ZM25 32L39 19L59 11L65 0H72L62 14L45 22Z',
      );
      cut('#456173', 'M4 59L24 52L41 49L52 47M7 38L12 36L31 5M40 20L56 11', 0.95);
      cut(ink, 'M50 48L51 80M66 40L76 38L82 28M69 39Q80 62 74 89M29 52Q22 83 29 119M31 54Q30 79 37 82', 1.3);
      block(
        ink,
        'M76 58Q82 75 90 78L79 73ZM75 83Q74 93 69 100L70 91ZM24 80Q11 90 16 107L20 96ZM29 100L37 114L38 120L32 114ZM29 109Q23 116 23 130L27 122Z',
      );
      block('#803338', 'M40 82C19 95 31 124 41 127H61C76 118 80 92 61 82Z');
      block(red, 'M42 82C26 89 26 115 42 124H61C75 117 76 90 60 82Z');
      block('#ff9b47', 'M46 83C35 92 35 114 46 123H57C64 113 66 92 56 83Z');
      block(paper, 'M49 82Q42 103 48 120Q51 125 56 121Q59 103 54 82Z');
      cut(
        '#8b312b',
        'M36 89Q51 94 66 89M32 98Q51 103 70 98M32 108Q50 113 70 108M37 118Q52 122 66 118',
        0.83,
        0.74,
      );
      block(ink, 'M40 79H62V84H40ZM41 124H61V130H41Z');
      cut(paper, 'M42 80H60M43 126H58M51 130V134', 0.92);
      block(red, 'M48 136L51 132L55 136L53 139L56 151L49 147L46 151L49 139Z');
      disc('#ffba64', 51, 136, 1.8);
      for (const [x, y] of [
        [37, 158],
        [74, 125],
        [109, 155],
        [83, 172],
        [163, 179],
        [43, 193],
        [60, 176],
      ])
        disc(paper, x, y, 1);
      block('#375765', 'M0 159L29 150L50 166L76 149L86 153L100 143L123 164L157 150L178 154L202 146V212H0Z');
      block(
        blue,
        'M0 163L21 156L40 170Q57 185 78 175L106 158L120 172L137 171L167 189L192 162L200 164V195H0Z',
      );
      block(
        '#72908a',
        'M0 190L46 189Q65 190 97 184Q119 180 143 185L170 187L113 187L73 194H20ZM0 202Q50 195 89 198L122 195L88 201H55L30 205Z',
      );
      cut(
        paper,
        'M29 184H54M45 187H66M31 200H56M50 204H86M38 211H55M52 216H69M36 222H47M63 229H80M42 236H54',
        0.96,
        0.75,
      );
      // A pale fox looking up, and the sweep of its brush around the hind legs.
      block(
        ink,
        'M0 246L9 243L15 246L24 240L38 248L52 246L68 249L77 244L91 245L100 238L122 240L147 230L157 237L184 210L203 216V285H0Z',
      );
      block(
        '#c88556',
        'M129 225Q151 216 161 202Q171 182 161 171Q183 175 185 195Q189 210 174 226L184 222L165 238L126 244L109 239Z',
      );
      block(
        paper,
        'M126 226C171 218 180 193 161 171Q183 181 182 199Q177 215 162 222L176 217Q160 239 124 236Z',
      );
      cut('#995636', 'M177 192Q183 209 156 223M169 220L150 229M159 223L139 229M170 211L153 220', 0.87);
      block(
        '#d08d58',
        'M81 178L88 181L113 164L111 185L105 192Q114 198 143 203Q168 212 149 231L149 237H107L95 243H80L96 232L89 219Z',
      );
      block(
        '#ffe6b4',
        'M60 168L74 171L82 169L87 148L95 169L109 161L103 181L98 187L110 199C120 201 145 202 150 215Q140 210 128 219L112 219L108 231L105 244L90 244L94 240L99 238L99 218L91 209L90 222L83 207L84 195L78 205L81 185L73 181L66 178Z',
      );
      block(
        ink,
        'M60 168L65 169L63 173ZM76 173L84 173L82 176L79 176ZM87 166L88 155L92 168ZM98 173L106 165L102 176Z',
      );
      cut(
        '#965136',
        'M67 176L75 177M86 179L89 176M85 186L89 181M88 191L95 182M92 194L98 186M95 201L100 192M102 205L101 201M107 211L106 204M111 212L110 204M117 210L115 205',
        0.85,
      );
      block(
        '#f7d192',
        'M167 220Q149 242 123 234L134 237Q119 238 111 233Q119 249 151 242L142 246Q175 241 182 213L172 221L178 209Z',
      );
      cut('#996944', 'M133 241Q162 239 171 229M148 234L158 231M137 235L148 236', 1);
      cut('#f9d596', 'M168 176Q180 181 183 192M173 179Q183 185 186 194M149 239Q165 237 176 225', 0.82);
      // Rushes in the near bank, cut into the dark foreground.
      cut(
        ink,
        'M11 259Q28 217 16 166M22 266Q28 225 41 199M12 261Q13 228 3 207M180 256Q177 210 194 156M185 252Q188 219 205 181',
        1.5,
      );
      block(
        ink,
        'M-6 211L13 228L20 259L26 231L37 212L29 242L48 214L42 237L62 222L47 245L36 258H0ZM178 244L184 199L200 176L190 207L204 199L208 237ZM14 176Q8 164 13 150Q19 161 17 176ZM36 209L42 188L45 183L44 197ZM191 172Q187 153 196 138Q200 150 191 172Z',
      );
      cut(
        blue,
        'M41 259L59 253L74 255M47 265L61 260L87 258M94 249L129 247M70 270L100 266M123 255L160 250L180 240M138 258L172 251M145 267L169 262L185 252',
        1.05,
      );
    }
    function fan() {
      const ink = '#0b2724',
        sage = '#649573',
        linen = '#ffd68c',
        cinnabar = '#ae442b';
      wash([0, '#102c2c'], [0.4, '#1f4b42'], [0.78, '#386657'], [1, '#152f2d']);
      // Slanting bamboo, with a second, faded stand behind it.
      function bamboo(x, y, angle, size, tone, highlight) {
        const group = draw('g', { transform: `translate(${x} ${y}) rotate(${angle}) scale(${size})` }, svg);
        for (let j = 0; j < 6; j++) {
          draw(
            'path',
            {
              fill: tone,
              d: 'M-3 1L-4 37L-6 39L-3 41H4L6 39L4 37L3 1Z',
              transform: `translate(0 ${j * 41})`,
            },
            group,
          );
          draw(
            'path',
            { fill: highlight, d: 'M1 4L1 38L3 36ZM-5 39L5 38L3 40Z', transform: `translate(0 ${j * 41})` },
            group,
          );
        }
        draw(
          'path',
          {
            stroke: tone,
            'stroke-width': 1.2,
            fill: 'none',
            d: 'M1 83Q26 64 54 63M19 72L24 56L41 42M37 67L58 78M1 124L20 118L41 122M4 166L-15 154L-34 155M2 43L-15 38L-30 27',
          },
          group,
        );
        draw(
          'path',
          {
            fill: tone,
            d: 'M21 68Q17 52 5 46Q9 57 21 68M24 56Q34 49 36 28Q27 35 24 56M29 52Q44 41 55 40Q43 51 29 52M24 76Q35 90 28 112Q25 85 24 76M38 68Q47 78 49 97Q35 87 38 68M43 71Q64 72 77 87Q56 84 43 71M50 63Q68 65 82 52Q59 55 50 63M14 120Q25 120 45 149Q23 141 14 120M19 118Q34 105 59 104Q46 113 19 118M30 120Q54 119 71 131Q51 132 30 120M-14 38Q-25 48 -21 70Q-11 50 -14 38M-11 39Q-18 24 -28 17Q-22 35 -11 39M-16 155Q-22 137 -42 124L-35 141Z',
          },
          group,
        );
      }
      bamboo(49, -47, 12, 0.89, '#346353', '#558467');
      bamboo(-17, 26, -20, 1.28, ink, '#54816a');
      bamboo(62, -12, 16, 0.82, '#102f27', sage);
      bamboo(217, 80, 9, 0.76, '#16372f', sage);
      block(ink, 'M0 248Q57 250 84 239L138 236L164 229L204 229V285H0Z');
      cut(
        sage,
        'M10 258L48 254M25 266L88 257M60 267L93 263M115 259L192 248M151 260L202 252M165 262L209 258',
        0.95,
        0.5,
      );
      cut('#7f9d65', 'M45 48L54 35M32 87L27 111M37 92L62 88M48 117L62 136M63 101L73 109', 0.86, 0.8);
      // Hand fan. Alternate planes meet along radial folds.
      layer = draw('g', { transform: 'translate(3 20) scale(.975 .955)' }, svg);
      const fanLayer = layer;
      const point = (r, a) =>
        [(104 + Math.sin(a) * r).toFixed(2), (248 - Math.cos(a) * r).toFixed(2)].join(' ');
      const rib = (i) => -1.15 + i * 0.115;
      for (let i = 0; i < 20; i++) {
        const a = rib(i),
          b = rib(i + 1),
          r = 107 - i * 0.72,
          s = r - 0.72;
        block(i % 2 ? '#e9ac62' : linen, `M${point(48, a)}L${point(r, a)}L${point(s, b)}L${point(48, b)}Z`);
      }
      const edge = Array.from({ length: 21 }, (_, i) => point(107 - i * 0.72, rib(i)));
      const bottom = Array.from({ length: 21 }, (_, i) => point(48, rib(20 - i)));
      const paper = draw('clipPath', { id: id + '-fan' }, defs);
      draw('path', { d: 'M' + edge.concat(bottom).join('L') + 'Z' }, paper);
      layer = draw('g', { 'clip-path': 'url(#' + id + '-fan)' }, fanLayer);
      disc(cinnabar, 79, 177, 12);
      block(
        '#819068',
        'M19 201L33 193L40 194L53 180L69 191L89 188L99 174L102 176L112 166L119 178L123 176L144 192L153 189L179 205L170 214L131 196L98 198L68 204L45 211Z',
      );
      block(
        '#3c6650',
        'M11 206L30 190L37 195L42 189L55 202L73 197L86 203L79 210L59 223L37 214L33 216ZM113 199L130 192L138 195L152 185L161 191L172 185L190 207L160 220L151 214Z',
      );
      cut(
        '#ffe6a4',
        'M33 203Q53 204 70 196H106M78 193H122M99 190L119 189M115 196L147 193M68 202H88M136 200L165 197',
        1.25,
      );
      geese(106, 159, ink);
      layer = fanLayer;
      for (let i = 0; i <= 20; i++) {
        const a = rib(i),
          r = 107 - i * 0.72;
        cut(i % 2 ? '#90482e' : '#ffe7a6', `M${point(47, a)}L${point(r, a)}`, 0.78, 0.68);
        cut('#be8041', `M104 248L${point(48, a)}`, 1.9);
        if (i % 2) cut('#f3cd87', `M104 248L${point(45, a)}`, 0.85);
        if (i < 20) cut('#794527', `M${point(r - 6, a)}L${point(r - 6.72, rib(i + 1))}`, 0.73);
      }
      cut('#632a21', 'M7 204L104 248L190 210', 5);
      cut('#eeb260', 'M7 203L104 247L190 209', 1.7);
      cut(
        cinnabar,
        'M105 250Q124 275 136 261Q148 251 154 259Q159 269 147 267Q138 266 145 257C149 251 159 257 164 259',
        2.4,
      );
      disc('#793a27', 104, 248, 5.8);
      disc(linen, 104, 248, 3.7);
      disc(ink, 104, 248, 1.8);
      block(
        '#c14a2c',
        'M159 258L165 254L173 253L187 255L200 251L190 257L206 257L187 263L197 264L179 266L164 261Z',
      );
      cut('#f59d47', 'M164 255L163 261M167 254L165 262M169 258L184 260M172 256L190 257', 1.25);
    }
    switch (book.title) {
      case '呐喊':
        riverNight();
        break;
      case '西游记':
        pilgrimage();
        break;
      case '聊斋志异':
        foxfire();
        break;
      default:
        fan();
    }
    return svg;
  }
  window.rizhiWoodcut = woodcut;
})();
