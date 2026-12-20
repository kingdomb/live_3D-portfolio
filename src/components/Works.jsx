import React from "react";
import { motion } from "framer-motion";

import { styles } from "../styles";
import { github } from "../assets";
import { SectionWrapper } from "../hoc";
import { projects } from "../constants";
import { fadeIn, textVariant } from "../utils/motion";

// Splits "Text [BRACKETED]" into the text and the bracketed part.
const splitBracketed = (text) => {
  const match = text.match(/(.*?)\s*\[(.*?)\]/);
  return match ? [match[1], match[2]] : [text, null];
};

const linkBase =
  'inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] px-4 rounded-lg text-[14px] font-semibold text-white transition-colors';

// variant 'featured': wide card, image beside the text from lg, stacked below.
// variant 'card': compact grid card. `wide` makes it span both columns of the
// two-column (sm to lg) grid so an odd card never sits alone in the last row.
const ProjectCard = ({
  index,
  variant = 'card',
  wide = false,
  name,
  description,
  tags,
  image,
  source_code_link,
  demo_link,
}) => {
  const featured = variant === 'featured';
  const [displayName, badge] = splitBracketed(name);
  const [displayDescription, note] = splitBracketed(description);
  const demoLabel = badge && /video/i.test(badge) ? 'Watch demo' : 'Live demo';

  const shell = featured
    ? 'grid lg:grid-cols-[1.25fr_1fr]'
    : 'flex flex-col h-full';
  const imageBox = featured
    ? 'aspect-video lg:aspect-auto lg:min-h-[360px]'
    : `aspect-video ${wide ? 'sm:aspect-[21/9] lg:aspect-video' : ''}`;

  return (
    <motion.div
      variants={fadeIn('up', 'spring', index * 0.25, 0.75)}
      initial='hidden'
      animate='show'
      className={featured ? '' : wide ? 'sm:col-span-2 lg:col-span-1' : ''}
      {...(featured ? { 'data-project-featured': '' } : { 'data-project-card': '' })}
    >
      <article className={`bg-tertiary rounded-2xl overflow-hidden ${shell}`}>
        <a
          href={demo_link}
          target='_blank'
          rel='noopener noreferrer'
          tabIndex={-1}
          data-project-image=''
          className={`relative block ${imageBox}`}
        >
          <img
            src={image}
            alt={`${displayName} screenshot`}
            loading='lazy'
            className='absolute inset-0 w-full h-full object-cover object-left-top'
          />
        </a>

        <div
          data-project-body=''
          className={`flex flex-col flex-grow min-w-0 gap-3 ${
            featured ? 'p-6 lg:p-8 justify-center' : 'p-5'
          }`}
        >
          {(badge || featured) && (
            <p className='text-[13px] font-bold uppercase tracking-wider lime-text-gradient'>
              {[featured ? 'Featured' : null, badge].filter(Boolean).join(' · ')}
            </p>
          )}
          <h3
            className={`text-white font-bold ${
              featured ? 'text-[24px] sm:text-[30px] leading-tight' : 'text-[20px]'
            }`}
          >
            {displayName}
          </h3>
          <p className='text-secondary text-[14px]'>
            {displayDescription}
            {note && (
              <span className='mt-2 text-[14px] font-bold block gold-text-gradient'>
                [{note}]
              </span>
            )}
          </p>

          <div className='flex flex-wrap gap-x-3 gap-y-1'>
            {tags.map((tag) => (
              <p key={`${name}-${tag.name}`} className={`text-[14px] ${tag.color}`}>
                #{tag.name}
              </p>
            ))}
          </div>

          <div className={`flex flex-wrap gap-3 pt-1 ${featured ? '' : 'mt-auto'}`}>
            <a
              href={demo_link}
              target='_blank'
              rel='noopener noreferrer'
              data-project-link='demo'
              aria-label={`${demoLabel}: ${displayName}`}
              className={`${linkBase} bg-[#804dee] hover:bg-[#6d3fd6]`}
            >
              {demoLabel}
            </a>
            <a
              href={source_code_link}
              target='_blank'
              rel='noopener noreferrer'
              data-project-link='source'
              aria-label={`Source code: ${displayName}`}
              className={`${linkBase} border border-white/20 hover:border-white/60`}
            >
              <img src={github} alt='' className='w-5 h-5 object-contain' />
              Source code
            </a>
          </div>
        </div>
      </article>
    </motion.div>
  );
};

const Works = () => {
  const [featured, ...rest] = projects;

  return (
    <>
      <motion.div
        variants={textVariant(0.2)}
        initial='hidden'
        animate='show'
        className='max-w-3xl lg:mx-auto'
      >
        <p className={`${styles.sectionSubText} `}>My work</p>
        <h2 className={`${styles.sectionHeadText}`}>Projects.</h2>
      </motion.div>

      <div className='w-full flex'>
        <motion.p
          variants={fadeIn('up', 'tween', 0.1, 1)}
          initial='hidden'
          animate='show'
          className='mt-3 text-secondary text-[17px] max-w-3xl leading-[30px] lg:mx-auto'
        >
          The following projects highlight my skills and experience through
          real-world examples. Each project is briefly outlined with links to
          the live demo and the GitHub repository. They demonstrate my ability
          to solve complex problems, work with various technologies, and manage
          projects efficiently.
        </motion.p>
      </div>

      <div className='mt-20'>
        <ProjectCard index={0} variant='featured' {...featured} />
      </div>

      <div
        data-project-grid=''
        className='mt-7 grid sm:grid-cols-2 lg:grid-cols-3 gap-7 items-stretch'
      >
        {rest.map((project, index) => (
          <ProjectCard
            key={`project-${project.name}`}
            index={index + 1}
            wide={rest.length % 2 === 1 && index === rest.length - 1}
            {...project}
          />
        ))}
      </div>
    </>
  );
};
export default SectionWrapper(Works, "projects");
